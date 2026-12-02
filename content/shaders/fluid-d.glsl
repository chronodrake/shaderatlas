#version 330 core
// GLSL reference. Populate these values and bind the four pass textures.
uniform struct Atlas {
  vec4 frameInfo, mouseInfo, drawInfo;
  vec4 uViscosity, uVorticity, uForce, uDissipation, uColorA, uColorB, uGlow;
} atlas;
uniform sampler2D channel0, channel1, channel2, channel3;
out vec4 fragColor;
vec4 shade(vec2 uv) {
 vec2 v=textureLod(channel0,uv,0).xy;
 float dt=clamp(atlas.frameInfo.w*60,.12,2.0);
 vec2 dye=textureLod(channel1,uv-v*dt,0).rg*pow(atlas.uDissipation.x,dt);
 float t=atlas.frameInfo.z;
 vec2 orbit=vec2(cos(t*.59),sin(t*.59))*vec2(.153,.114);
 vec2 a=uv-(vec2(.49,.53)+orbit);
 vec2 b=uv-(vec2(.53,.48)-orbit);
 vec2 m=uv-atlas.mouseInfo.xy;
 float flow=length(atlas.mouseInfo.zw)*32;
 float inject=exp(-dot(m,m)*430)*min(1.9,flow+atlas.drawInfo.y*.11);
 float strand=1+.3*sin(dot(a,vec2(213,197))+t*.8);
 dye+=vec2(.208*exp(-dot(a,a)*620)*strand,.174*exp(-dot(b,b)*690))*dt;
 dye+=inject*vec2(.65,.35+.3*sin(t*2));
 return vec4(clamp(dye,vec2(0),vec2(8)),0,1);
}

void main(){
 vec2 uv=gl_FragCoord.xy/atlas.frameInfo.xy;
 fragColor=shade(vec2(uv.x,1.-uv.y));
}
