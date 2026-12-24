# CCBlade.jl 1.0.0, Julia 1.10.10. In a separate working directory, save the UIUC
# Volume 2 DA4022 geometry (r/R, c/R, beta in degrees, one header) as geom.txt.
using CCBlade
D=.127; R=D/2; rho=1.225
airfile=joinpath(dirname(pathof(CCBlade)),"..","data","naca4412.dat")
af=AlphaAF(airfile)
geom = [parse.(Float64,split(line)) for line in readlines("geom.txt")[2:end]]
function evaluate(B,rpm,j,n=1)
    rotor=Rotor(.125*R,R,B)
    # First node at .15R. Half station inwards for the hub. Retain the measured chord variation up to 1R.
    if n==1
        g=geom[1:end-1]
    else
        g=[(1-x)*geom[i]+x*geom[i+1] for i=1:length(geom)-1 for x in 0:1/n:(1-1/n)]
    end
    r=[a[1]*R for a in g]
    sections=Section.(r,[a[2]*R for a in g],[deg2rad(a[3]) for a in g],Ref(af))
    om=rpm*pi/30
    ops=simple_op.(j*rpm/60*D,om,r,rho;mu=1.81e-5,asound=343.)
    out=solve.(Ref(rotor),sections,ops;implicitad_option=false)
    T,Q=thrusttorque(rotor,sections,out)
    @assert all(isfinite.([T,Q]))
    (T,Q,T/om^2,Q/om^2)
end
open("aero.csv","w") do out
    println(out,"b,rpm,j,T,Q,kt,kq,mesh")
    for b in 2:4
        println(b," static 5400/2800/12000 ",[evaluate(b,r,0.,6) for r in (5400,2800,12000)])
        for j in 0.:.01:.85
            for mesh in (6,12)
                println(out,join((b,5400,j,evaluate(b,5400,j,mesh)...,mesh),","))
            end
        end
    end
end
