#version 330 core
// GLSL reference. Populate these values and bind the four pass textures.
uniform struct Atlas {
  vec4 frameInfo, mouseInfo, drawInfo;
  vec4 uViscosity, uVorticity, uForce, uDissipation, uColorA, uColorB, uGlow;
} atlas;
uniform sampler2D channel0, channel1, channel2, channel3;
out vec4 fragColor;
vec4 shade(vec2 uv) {
 vec2 size=vec2(textureSize(channel0,0));
 vec2 d=textureLod(channel0,uv,0).rg;
 vec2 v=textureLod(channel1,uv,0).xy;
 vec2 shift=vec2(2.5,2.5)/size;
 vec2 soft=(textureLod(channel0,uv+shift+v*.28,0).rg+textureLod(channel0,uv-shift,0).rg)*.5;
 vec3 color=d.x*atlas.uColorA.rgb+d.y*atlas.uColorB.rgb;
 vec3 bloom=(soft.x*atlas.uColorA.rgb+soft.y*atlas.uColorB.rgb)*atlas.uGlow.x*.53;
 vec3 background=vec3(.007,.014,.023)*mix(.52,1.8,1-clamp(length(uv-.5),0,1));
 return vec4(pow(1-exp(-(color*.95+bloom+background)),vec3(.78)),1);
}

void main(){
 vec2 uv=gl_FragCoord.xy/atlas.frameInfo.xy;
 fragColor=shade(vec2(uv.x,1.-uv.y));
}
