fn pressure(uv:vec2f)->f32 {return textureSampleLevel(channel1,atlasSampler,uv,0).x;}
fn shade(uv:vec2f)->vec4f {
 let h=1/atlas.frameInfo.xy;let x=vec2f(h.x,0);let y=vec2f(0,h.y);
 let v=textureSampleLevel(channel0,atlasSampler,uv,0).xy;
 let gradient=.5*vec2f(pressure(uv+x)-pressure(uv-x),pressure(uv+y)-pressure(uv-y));
 return vec4f(v-gradient,0,1);
}
