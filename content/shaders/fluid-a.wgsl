fn src(uv:vec2f)->vec2f {return textureSampleLevel(channel0,atlasSampler,uv,0).xy;}
fn swirl(uv:vec2f,c:vec2f,f:f32)->vec2f {
 let d=uv-c;return vec2f(-d.y,d.x)*exp(-dot(d,d)*27)*f;
}
fn curlAt(uv:vec2f,h:vec2f)->f32 {
 return .5*(src(uv+vec2f(h.x,0)).y-src(uv-vec2f(h.x,0)).y-src(uv+vec2f(0,h.y)).x+src(uv-vec2f(0,h.y)).x);
}
fn shade(uv:vec2f)->vec4f {
 let h=1/atlas.frameInfo.xy;
 let dt=clamp(atlas.frameInfo.w*60,.12,2.0);
 let v=src(uv);
 let advected=src(uv-v*dt);
 let average=.25*(src(uv+vec2f(h.x,0))+src(uv-vec2f(h.x,0))+src(uv+vec2f(0,h.y))+src(uv-vec2f(0,h.y)));
 var vel=mix(advected,average,clamp(atlas.uViscosity.x*35,0,.8))*.988;
 let c=curlAt(uv,h);
 let g=vec2f(abs(curlAt(uv+vec2f(h.x,0),h))-abs(curlAt(uv-vec2f(h.x,0),h)),abs(curlAt(uv+vec2f(0,h.y),h))-abs(curlAt(uv-vec2f(0,h.y),h)));
 vel+=vec2f(g.y,-g.x)*inverseSqrt(dot(g,g)+1e-10)*c*atlas.uVorticity.x*.48;
 let t=atlas.frameInfo.z;
 vel+=dt*(swirl(uv,vec2f(.37+.05*sin(t*.52),.51),.009)+swirl(uv,vec2f(.63,.47+.04*cos(t*.63)),-.008));
 let d=uv-atlas.mouseInfo.xy;
 let pointerDelta=clamp(atlas.mouseInfo.zw,vec2f(-.11),vec2f(.11));
 vel+=pointerDelta*exp(-dot(d,d)*330)*atlas.uForce.x*mix(.54,1.15,atlas.drawInfo.y);
 if(any(uv<h*1.5)||any(uv>1-h*1.5)){vel=vec2f(0);}
 return vec4f(clamp(vel,vec2f(-.08),vec2f(.08)),0,1);
}
