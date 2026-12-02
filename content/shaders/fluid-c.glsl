#version 330 core
// GLSL reference. Populate these values and bind the four pass textures.
uniform struct Atlas {
  vec4 frameInfo, mouseInfo, drawInfo;
  vec4 uViscosity, uVorticity, uForce, uDissipation, uColorA, uColorB, uGlow;
} atlas;
uniform sampler2D channel0, channel1, channel2, channel3;
out vec4 fragColor;
float pressure(vec2 uv) {return textureLod(channel1,uv,0).x;}
vec4 shade(vec2 uv) {
 vec2 h=1.0/atlas.frameInfo.xy;vec2 x=vec2(h.x,0);vec2 y=vec2(0,h.y);
 vec2 v=textureLod(channel0,uv,0).xy;
 vec2 gradient=.5*vec2(pressure(uv+x)-pressure(uv-x),pressure(uv+y)-pressure(uv-y));
 return vec4(v-gradient,0,1);
}

void main(){
 vec2 uv=gl_FragCoord.xy/atlas.frameInfo.xy;
 fragColor=shade(vec2(uv.x,1.-uv.y));
}
