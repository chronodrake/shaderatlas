#version 330 core
// GLSL reference. Populate these values and bind the four pass textures.
uniform struct Atlas {
  vec4 frameInfo, mouseInfo, drawInfo;
  vec4 uViscosity, uVorticity, uForce, uDissipation, uColorA, uColorB, uGlow;
} atlas;
uniform sampler2D channel0, channel1, channel2, channel3;
out vec4 fragColor;
vec2 src(vec2 uv) {return textureLod(channel0,uv,0).xy;}
vec2 swirl(vec2 uv,vec2 c,float f) {
 vec2 d=uv-c;return vec2(-d.y,d.x)*exp(-dot(d,d)*27)*f;
}
float curlAt(vec2 uv,vec2 h) {
 return .5*(src(uv+vec2(h.x,0)).y-src(uv-vec2(h.x,0)).y-src(uv+vec2(0,h.y)).x+src(uv-vec2(0,h.y)).x);
}
vec4 shade(vec2 uv) {
 vec2 h=1.0/atlas.frameInfo.xy;
 float dt=clamp(atlas.frameInfo.w*60,.12,2.0);
 vec2 v=src(uv);
 vec2 advected=src(uv-v*dt);
 vec2 average=.25*(src(uv+vec2(h.x,0))+src(uv-vec2(h.x,0))+src(uv+vec2(0,h.y))+src(uv-vec2(0,h.y)));
 vec2 vel=mix(advected,average,clamp(atlas.uViscosity.x*35,0,.8))*.988;
 float c=curlAt(uv,h);
 vec2 g=vec2(abs(curlAt(uv+vec2(h.x,0),h))-abs(curlAt(uv-vec2(h.x,0),h)),abs(curlAt(uv+vec2(0,h.y),h))-abs(curlAt(uv-vec2(0,h.y),h)));
 vel+=vec2(g.y,-g.x)*inversesqrt(dot(g,g)+1e-10)*c*atlas.uVorticity.x*.48;
 float t=atlas.frameInfo.z;
 vel+=dt*(swirl(uv,vec2(.37+.05*sin(t*.52),.51),.009)+swirl(uv,vec2(.63,.47+.04*cos(t*.63)),-.008));
 vec2 d=uv-atlas.mouseInfo.xy;
 vec2 pointerDelta=clamp(atlas.mouseInfo.zw,vec2(-.11),vec2(.11));
 vel+=pointerDelta*exp(-dot(d,d)*330)*atlas.uForce.x*mix(.54,1.15,atlas.drawInfo.y);
 if(any(lessThan(uv,h*1.5))||any(greaterThan(uv,1-h*1.5))){vel=vec2(0);}
 return vec4(clamp(vel,vec2(-.08),vec2(.08)),0,1);
}

void main(){
 vec2 uv=gl_FragCoord.xy/atlas.frameInfo.xy;
 fragColor=shade(vec2(uv.x,1.-uv.y));
}
