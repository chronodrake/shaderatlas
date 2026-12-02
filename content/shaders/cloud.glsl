#version 330 core
// GLSL reference. Populate these values and bind the four pass textures.
uniform struct Atlas {
  vec4 frameInfo, mouseInfo, drawInfo;
  vec4 uHeight, uWind, uCoverage, uDensity, uSunDir, uSteps, uLightSteps, uExposure;
} atlas;
uniform sampler2D channel0, channel1, channel2, channel3;
out vec4 fragColor;
float hash3(vec3 p) {
 vec3 q=fract(p*vec3(.1031,.1030,.0973));
 vec3 r=q+dot(q,q.yxz+33.33);
 return fract((r.x+r.y)*r.z);
}
float valueNoise3(vec3 p) {
 vec3 i=floor(p);vec3 f=fract(p);vec3 u=f*f*(3-2*f);
 float bottom=mix(mix(hash3(i),hash3(i+vec3(1,0,0)),u.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),u.x),u.y);
 vec3 j=i+vec3(0,0,1);
 float top=mix(mix(hash3(j),hash3(j+vec3(1,0,0)),u.x),mix(hash3(j+vec3(0,1,0)),hash3(j+vec3(1,1,0)),u.x),u.y);
 return mix(bottom,top,u.z);
}
float fbm3(vec3 point) {
 mat3 rotate=mat3(vec3(.8,.6,0),vec3(-.48,.64,.6),vec3(.36,-.48,.8));
 vec3 p=point;float sum=0.0;float weight=.53;
 for(int octave=0;octave<4;octave++){sum+=valueNoise3(p)*weight;p=rotate*p*2.03+vec3(3.1,9.7,4.4);weight*=.48;}
 return sum;
}
float density(vec3 point) {
 float bottom=atlas.uHeight.x*2.0-.08;
 float y=(point.y-bottom)/1.08;
 float envelope=smoothstep(0,.28,y)*(1-smoothstep(.56,1,y));
 if(envelope<.001||atlas.uCoverage.x<.001){return 0.0;}
 vec2 wind=atlas.uWind.xy*atlas.frameInfo.z*2.5;
 vec3 p=(point+vec3(wind.x,0,wind.y))*vec3(.68,1.48,.69)+vec3(1.5,3.7,0);
 float cutoff=mix(.72,.19,atlas.uCoverage.x);
 return max(0,fbm3(p)-cutoff)*envelope*atlas.uDensity.x*13.5;
}
float lightMarch(vec3 p,vec3 sun,int n) {
 float optical=0.0;
 for(int i=0;i<8;i++){if(i>=n){break;} optical+=density(p+sun*(float(i)+.8)*.31)*.38;}
 return exp(-optical);
}
vec4 shade(vec2 uv) {
 vec2 screen=(vec2(uv.x,1-uv.y)*2-1)*vec2(atlas.frameInfo.x/atlas.frameInfo.y,1);
 vec3 eye=vec3(0,0,-3.3);
 vec3 dir=normalize(vec3(screen.x*.76,screen.y*.58+.15,1));
 vec3 sun=normalize(atlas.uSunDir.xyz+vec3(.0001,.0002,.0003));
 float glow=pow(max(dot(dir,sun),0),12);
 float sunDisk=smoothstep(.9975,.9996,dot(dir,sun));
 float horizon=exp(-abs(dir.y)*4.0);
 vec3 sky=mix(vec3(.087,.26,.49),vec3(.76,.49,.30),horizon)+vec3(1,.49,.19)*(glow*.29+sunDisk*1.9);
 vec3 total=vec3(0);float transmission=1.0;
 float bottom=atlas.uHeight.x*2.0-.08;
 float t0=max(0,bottom/max(.0001,dir.y));
 float t1=min(32.0,(bottom+1.08)/max(.0001,dir.y));
 int stepCount=int(clamp(atlas.uSteps.x*mix(.60,1,atlas.drawInfo.z),16,96));
 int lightCount=int(clamp(atlas.uLightSteps.x*mix(.72,1,atlas.drawInfo.z),3,8));
 float dt=(t1-t0)/float(stepCount);
 if(dir.y>0&&dt>0){
  for(int i=0;i<96;i++){
   if(i>=stepCount||transmission<.012){break;}
   float t=t0+(float(i)+.52)*dt;
   vec3 p=eye+dir*t;float sigma=density(p);
   if(sigma>.003){
    float fromSun=lightMarch(p,sun,lightCount);
    float absorbed=1-exp(-sigma*dt);
    vec3 clouds=vec3(.17,.23,.32)+vec3(.95,.57,.30)*fromSun*(.47+glow*.80);
    float haze=1-exp(-t*.039);
    total+=transmission*absorbed*mix(clouds,sky,haze);
    transmission*=1-absorbed;
   }
  }
 }
 vec3 linear=(total+transmission*sky)*atlas.uExposure.x;
 vec3 rgb=pow(1-exp(-linear*1.45),vec3(.86));
 return vec4(rgb,1);
}

void main(){
 vec2 uv=gl_FragCoord.xy/atlas.frameInfo.xy;
 fragColor=shade(vec2(uv.x,1.-uv.y));
}
