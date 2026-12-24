// Local serial transport for the Drive Lab. No arguments, device paths or
// network listeners. Only ever talks to its own newly allocated pty.
use std::{
    ffi::{c_char, c_int, c_void, CStr},
    fs::{self, File},
    io::{self, Read, Write},
    os::unix::{
        fs::{FileTypeExt, PermissionsExt},
        io::FromRawFd,
    },
    thread,
};

#[cfg_attr(target_os = "linux", link(name = "util"))]
extern "C" {
    fn openpty(master: *mut c_int, slave: *mut c_int, name: *mut c_char, term: *const c_void, size: *const c_void) -> c_int;
    fn tcgetattr(fd: c_int, term: *mut c_void) -> c_int;
    fn tcsetattr(fd: c_int, when: c_int, term: *const c_void) -> c_int;
    fn cfmakeraw(term: *mut c_void);
    fn ttyname_r(fd: c_int, buf: *mut c_char, len: usize) -> c_int;
    fn fchmod(fd: c_int, mode: Mode) -> c_int;
}
#[cfg(target_os = "macos")]
type Mode = u16;
#[cfg(target_os = "linux")]
type Mode = u32;

fn main() -> io::Result<()> {
    let (mut master, mut slave) = (-1, -1);
    let mut name = [0 as c_char; 1024];
    // Opaque storage for libc's native termios (Darwin and Linux).
    let mut attrs = [0u64; 64];
    let ptr = attrs.as_mut_ptr().cast();
    unsafe {
        if openpty(&mut master, &mut slave, std::ptr::null_mut(),
                   std::ptr::null(), std::ptr::null()) < 0
            || fchmod(slave, 0o600) != 0
            || ttyname_r(slave, name.as_mut_ptr(), name.len()) != 0
            || tcgetattr(slave, ptr) != 0
        {
            return Err(io::Error::last_os_error());
        }
        cfmakeraw(ptr);
        if tcsetattr(slave, 0, ptr) != 0 {
            return Err(io::Error::last_os_error());
        }
    }
    let path = unsafe { CStr::from_ptr(name.as_ptr()) }.to_string_lossy();
    let mut out = unsafe { File::from_raw_fd(master) };
    let _hold = unsafe { File::from_raw_fd(slave) };
    let metadata = fs::symlink_metadata(path.as_ref())?;
    if !metadata.file_type().is_char_device()
        || metadata.permissions().mode() & 0o077 != 0
    {
        return Err(io::Error::other("expected a private PTY"));
    }
    println!("{path}");
    io::stdout().flush()?;
    let mut input = out.try_clone()?;
    thread::spawn(move || {
        let mut bytes = [0u8; 4096];
        let mut stdout = io::stdout().lock();
        while let Ok(n) = input.read(&mut bytes) {
            if n == 0 || stdout.write_all(&bytes[..n]).is_err() || stdout.flush().is_err() {
                break;
            }
        }
        std::process::exit(1);
    });
    // The parent owns stdin. Its exit tears down both PTY descriptors.
    io::copy(&mut io::stdin().lock(), &mut out)?;
    Ok(())
}
