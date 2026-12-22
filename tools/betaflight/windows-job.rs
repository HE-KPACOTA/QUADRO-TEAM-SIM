// Compiled into the pinned Windows ofs-sim only. Job limits propagate to every
// Betaflight reboot and to the one-shot process that seeds the EEPROM.
// Keep the only job handle in OFS. Closing it on process teardown frees just
// the processes owned by this launch, including after a hard Windows stop.
use std::{
    ffi::c_void,
    io,
    mem,
    os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle, RawHandle},
};

#[repr(C)]
#[derive(Default)]
struct BasicLimits {
    process_time: i64,
    job_time: i64,
    flags: u32,
    min_working_set: usize,
    max_working_set: usize,
    process_limit: u32,
    affinity: usize,
    priority: u32,
    scheduling: u32,
}

#[repr(C)]
#[derive(Default)]
struct ExtendedLimits {
    basic: BasicLimits,
    io_counters: [u64; 6],
    memory_limits_and_peaks: [usize; 4],
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> RawHandle;
    fn SetInformationJobObject(job: RawHandle, class: u32, info: *const c_void, size: u32) -> i32;
    fn AssignProcessToJobObject(job: RawHandle, process: RawHandle) -> i32;
    fn GetCurrentProcess() -> RawHandle;
    fn OpenProcess(access: u32, inherit: i32, pid: u32) -> RawHandle;
    fn WaitForSingleObject(object: RawHandle, ms: u32) -> u32;
}

fn owned(handle: RawHandle) -> io::Result<OwnedHandle> {
    if handle.is_null() {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: CreateJobObjectW and OpenProcess return an owned handle on success.
    Ok(unsafe { OwnedHandle::from_raw_handle(handle) })
}

pub fn attach() -> io::Result<()> {
    const SYNCHRONIZE: u32 = 0x0010_0000;
    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x2000;
    const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: u32 = 9;
    const _: () = assert!(mem::size_of::<ExtendedLimits>() == 144);
    let Some(pid) = std::env::var_os("QUADRO_CONTROLLER_PID") else { return Ok(()) };
    let pid: u32 = pid.to_string_lossy().parse()
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "invalid parent PID"))?;
    let mut limits = ExtendedLimits::default();
    limits.basic.flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    // SAFETY: only request read-only wait permission. The unnamed job uses
    // non-inheritable handles. The extended limits are a Win64 C-layout struct.
    let parent = unsafe { owned(OpenProcess(SYNCHRONIZE, 0, pid))? };
    unsafe {
        let job = owned(CreateJobObjectW(std::ptr::null(), std::ptr::null()))?;
        if SetInformationJobObject(job.as_raw_handle(), JOB_OBJECT_EXTENDED_LIMIT_INFORMATION,
            std::ptr::from_ref(&limits).cast(), mem::size_of_val(&limits) as u32) == 0
            || AssignProcessToJobObject(job.as_raw_handle(), GetCurrentProcess()) == 0
        {
            return Err(io::Error::last_os_error());
        }
        // The kernel closes this handle at process exit. Dropping it earlier
        // would terminate the main process before the gRPC server had drained.
        mem::forget(job);
    }
    std::thread::Builder::new().name("quadro-parent".into()).spawn(move || {
        // SAFETY: this thread owns the process handle for the entire wait.
        unsafe { WaitForSingleObject(parent.as_raw_handle(), u32::MAX); }
        std::process::exit(1);
    })?;
    Ok(())
}
