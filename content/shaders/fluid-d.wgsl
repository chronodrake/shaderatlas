fn shade(uv:vec2f)->vec4f {
 let v=textureSampleLevel(channel0,atlasSampler,uv,0).xy;
 let dt=clamp(atlas.frameInfo.w*60,.12,2.0);
 var dye=textureSampleLevel(channel1,atlasSampler,uv-v*dt,0).rg*pow(atlas.uDissipation.x,dt);
 let t=atlas.frameInfo.z;
 let orbit=vec2f(cos(t*.59),sin(t*.59))*vec2f(.153,.114);
 let a=uv-(vec2f(.49,.53)+orbit);
 let b=uv-(vec2f(.53,.48)-orbit);
 let m=uv-atlas.mouseInfo.xy;
 let flow=length(atlas.mouseInfo.zw)*32;
 let inject=exp(-dot(m,m)*430)*min(1.9,flow+atlas.drawInfo.y*.11);
 let strand=1+.3*sin(dot(a,vec2f(213,197))+t*.8);
 dye+=vec2f(.208*exp(-dot(a,a)*620)*strand,.174*exp(-dot(b,b)*690))*dt;
 dye+=inject*vec2f(.65,.35+.3*sin(t*2));
 return vec4f(clamp(dye,vec2f(0),vec2f(8)),0,1);
}
