// Original example for the parametric model library. Dimensions in millimetres.
/* [Tag] */
Length = 56; // [30:1:90]
Width = 25; // [16:1:65]
Thickness = 3; // [2:0.5:8]
CornerRadius = 5; // [2:0.5:10]
HoleDiameter = 5; // [3:0.5:8]

/* [Hidden] */
r = min(CornerRadius, Width/2-0.5);
hole_offset = max(r+2, HoleDiameter/2+3.5);
difference() {
    linear_extrude(Thickness) hull()
        for (x=[r, Length-r], y=[r, Width-r])
            translate([x,y]) circle(r, $fn=56);
    translate([hole_offset,Width/2,-0.1])
        cylinder(d=HoleDiameter,h=Thickness+0.2,$fn=56);
}
