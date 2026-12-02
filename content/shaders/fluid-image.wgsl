fn shade(uv:vec2f)->vec4f {
 let size=vec2f(textureDimensions(channel0));
 let d=textureSampleLevel(channel0,atlasSampler,uv,0).rg;
 let v=textureSampleLevel(channel1,atlasSampler,uv,0).xy;
 let shift=vec2f(2.5,2.5)/size;
 let soft=(textureSampleLevel(channel0,atlasSampler,uv+shift+v*.28,0).rg+textureSampleLevel(channel0,atlasSampler,uv-shift,0).rg)*.5;
 let color=d.x*atlas.uColorA.rgb+d.y*atlas.uColorB.rgb;
 let bloom=(soft.x*atlas.uColorA.rgb+soft.y*atlas.uColorB.rgb)*atlas.uGlow.x*.53;
 let background=vec3f(.007,.014,.023)*mix(.52,1.8,1-clamp(length(uv-.5),0,1));
 return vec4f(pow(1-exp(-(color*.95+bloom+background)),vec3f(.78)),1);
}
