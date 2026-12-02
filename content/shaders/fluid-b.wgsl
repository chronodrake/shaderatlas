fn velocity(uv:vec2f)->vec2f {return textureSampleLevel(channel0,atlasSampler,uv,0).xy;}
fn pressure(uv:vec2f)->f32 {return textureSampleLevel(channel1,atlasSampler,uv,0).x;}
fn shade(uv:vec2f)->vec4f {
 let h=1/atlas.frameInfo.xy;let x=vec2f(h.x,0);let y=vec2f(0,h.y);
 let div=.5*(velocity(uv+x).x-velocity(uv-x).x+velocity(uv+y).y-velocity(uv-y).y);
 let p=(pressure(uv+x)+pressure(uv-x)+pressure(uv+y)+pressure(uv-y)-div)*.25;
 return vec4f(p,0,0,1);
}
