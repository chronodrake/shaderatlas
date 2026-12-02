#version 330 core
#ifdef VERTEX
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 model,viewProjection;
uniform mat3 normalMatrix;
uniform float phase,wobble;
out vec3 worldPosition,worldNormal;
void main(){
 float wave=sin(position.x*5.+phase)*sin(position.z*3.-phase*.63);
 vec4 p=model*vec4(position+normal*wave*wobble,1.);
 worldPosition=p.xyz;
 worldNormal=normalize(normalMatrix*normal+vec3(wave*.08,0.,-wave*.08));
 gl_Position=viewProjection*p;
}
#else
in vec3 worldPosition,worldNormal;
out vec4 fragColor;
uniform vec3 cameraPosition,baseColor,subsurfaceColor;
uniform float thickness,roughness,ior,rimPower;
void main(){
 vec3 n=normalize(worldNormal),v=normalize(cameraPosition-worldPosition);
 vec3 l=normalize(vec3(-.65,.9,.75)), fill=normalize(vec3(.5,.25,-1));
 float facing=clamp(dot(n,v),0.,1.);
 float rim=pow(1.-facing,rimPower);
 float f0=pow((ior-1.)/(ior+1.),2.);
 float diffuse=clamp(dot(n,l),0.,1.);
 float sss=(dot(n,fill)*.5+.5)*thickness*(.4+.6*facing);
 float spec=pow(max(dot(n,normalize(l+v)),.001),mix(98.,8.,roughness))*(.8-.38*roughness);
 float bounce=pow(max(dot(n,normalize(fill+v)),.001),12.)*.24;
 vec3 color=baseColor*(.13+.53*diffuse)+subsurfaceColor*sss*1.21+vec3(.64,.91,1.)*(rim*.86+f0*.7)+vec3(1.,.94,.85)*spec+vec3(.49,.77,.85)*bounce;
 fragColor=vec4(color,clamp(.4+thickness*.29+rim*.28,0.,.98));
}
#endif
