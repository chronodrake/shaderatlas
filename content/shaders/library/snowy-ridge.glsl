// GLSL reference for the user-supplied orbiting terrain shader.
#define MAX_STEPS 110
#define MAX_DIST 320.0
#define SURF_DIST 0.002

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = smoothstep(vec2(0), vec2(1), fract(p));
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1)), f.x), f.y);
}
mat2 rot2(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}
float fbm(vec2 p) {
    vec2 p1 = rot2(0.6) * p * 2.03;
    vec2 p2 = rot2(0.9) * p1 * 2.01;
    vec2 p3 = rot2(1.2) * p2 * 1.97;
    vec2 p4 = rot2(0.4) * p3 * 2.02;
    return noise(p) * 0.5 + noise(p1) * 0.25 + noise(p2) * 0.1
         + noise(p3) * 0.028125 + noise(p4) * 0.006875;
}
float terrain(vec2 p) {
    float n = fbm(p * 0.55);
    float h = fbm(p * 0.08) + 0.35 * fbm(p * 0.22) - 0.12 * n * n + 0.06 * fbm(p * 1.3);
    return mix(h, smoothstep(0.0, 1.0, h) * 0.75 + h * 0.25, 0.35) * 26.0 - 10.0;
}
vec3 normalAt(vec3 p) {
    float e = 0.004;
    float h = terrain(p.xz);
    return normalize(vec3(h - terrain(p.xz + vec2(e, 0)), e, h - terrain(p.xz + vec2(0, e))));
}
vec3 sky(vec3 ray, vec3 sun) {
    vec3 color = mix(vec3(0.62, 0.76, 0.90), vec3(0.88, 0.92, 0.97),
                     pow(max(ray.y + 0.1, 0.0), 0.55));
    color += vec3(1.0, 0.9, 0.75) * pow(max(dot(ray, sun), 0.0), 10.0) * 0.1;
    color = mix(color, vec3(0.95, 0.97, 1.0), pow(max(ray.y, 0.0), 0.35) * 0.15);
    if (ray.y > 0.02) {
        vec2 uv = ray.xz / max(ray.y, 0.01) * 0.35 + vec2(iTime * 0.12, 0.0);
        color = mix(color, vec3(1), smoothstep(0.30, 0.65, fbm(uv * 1.4)) * 0.95);
    }
    return color;
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
    float angle = iTime * 0.012;
    vec3 origin = vec3(sin(angle) * 80.0, 22.0, cos(angle) * 80.0);
    vec3 forward = normalize(vec3(0.0, 4.0, 0.0) - origin);
    vec3 right = normalize(cross(vec3(0, 1, 0), forward));
    vec3 up = cross(forward, right);
    vec3 ray = normalize(forward + uv.x * right + uv.y * up);
    vec3 sun = normalize(vec3(0.5, 0.4, 0.6));
    vec3 background = sky(ray, sun);
    vec3 color = background;
    float distance = 0.0;
    for (int i = 0; i < MAX_STEPS && distance < MAX_DIST; ++i) {
        vec3 p = origin + ray * distance;
        float h = terrain(p.xz);
        float surface = (p.y - h) * 0.7;
        if (surface < SURF_DIST) {
            vec3 n = normalAt(p);
            float diff = smoothstep(-0.1, 1.0, max(dot(n, sun), 0.0));
            float snowHigh = smoothstep(6.0, 13.0, h);
            float snowMid = smoothstep(2.0, 7.0, h);
            vec3 rock = mix(vec3(0.55, 0.48, 0.42), vec3(0.38, 0.34, 0.30), fbm(p.xz * 0.45));
            vec3 snow = mix(vec3(0.97, 0.98, 1.0), vec3(0.86, 0.90, 0.96), fbm(p.xz * 0.6) * 0.25);
            vec3 material = mix(mix(rock, snow, snowMid), snow, snowHigh * 0.6);
            vec3 light = mix(vec3(0.72, 0.78, 0.88), vec3(1), diff) * (diff * 0.7 + 0.4);
            color = material * light + vec3(1.0, 0.92, 0.78) * diff * 0.1;
            color *= 0.55 + 0.45 * smoothstep(-4.0, 2.0, h);
            color = mix(color, background, (1.0 - exp(-distance * 0.025)) * 0.42);
            color += pow(max(dot(reflect(-sun, n), -ray), 0.0), 18.0) * 0.12 * snowHigh;
            break;
        }
        distance += surface * 0.78;
    }
    color = pow(color, vec3(0.9));
    color /= 1.0 + color * 0.12;
    float haze = pow(max(ray.y + 0.15, 0.0), 0.4) * 0.08;
    fragColor = vec4(mix(color, vec3(0.94, 0.96, 1.0), haze), 1.0);
}
