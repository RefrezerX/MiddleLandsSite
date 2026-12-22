/* MiddleLands — объёмный логотип на главной (чистый WebGL2, без библиотек).
   Каждая клетка логотипа — отдельный столбик: чёрная плита снизу, тёмная ступень, лицо букв сверху.
   Старт: плоская картинка вырастает в объём. Дальше: свет идёт за курсором, логотип можно крутить,
   по клику он разлетается на блоки и собирается обратно.
   Нет WebGL2 или что-то сломалось — остаётся обычная картинка img/logo.png.
   Строка MAP собирается из картинки: python tools/logo-voxels.py logo.png */
(function () {
  'use strict';
  var box = document.querySelector('[data-logo3d]');
  if (!box) return;
  var img = box.querySelector('img');
  if (!img) return;

  var W = 83, H = 40;
  var MAP = '....aaaaaa.....aaaaaaaaaaaaaaaaaaaaaaaa..aaaaaaaaaaa..aaaaaa......aaaaaaaaaaaaa........aiiiia.....aiiiiaaiiiiiaaiiiiiiiiiaa.aiiiiiiiiiaa.aiiiia......aiiiiiiiiiiia.......aaggggaa..aaahgggaaiggggaahggdgggggiaaahggggdgggiaaahggia.....aahggggggdgggaa......aidggdca..aiidgggaaiggggaaigggggggggiaahgggggggggiaahggia.....aahggggggggggga......aiggggga..aagggggaaiggddaaigggccgggggaahggddccggggaahggiaa....aahgggggcccccca......aigggggaaaaaggdggaaeggggaaigggaagggggaahggggaaggggaahgggia....aacdggggcccccca.....aaigggggaaaaaggddcahhgggaahggggaagggggaahggggaaggggaahgggha....aaagggggaaaaaaaa....aiiggggggggggggggaahggggaahggggaaggggdaahggggaaggggaacgggha....aaagggggaaaaaaaa....ahgggggggggggggggaahggggaahggggaagggdgaahggggaaggggaacgggha.....aagggggiiiiiiia....ahgggggggggggggggaahggggaahggggaagggfgaadggggaagggeaacggghaa....aagggggggdgggga....ahgggccggggccggggaahggdfaahggggaagdfffaagggggaafffffacggdgha....aaggfdgggggggga...aaggggaagggdaaggggaagffffaagggfgaagffffaagfgefaafffffaafggdga....aaggggggcccccca...ahggggaagggdagggggaggfffgaagfffgahgffffaagfgffaafffffaafggdga....aacgggggcccccaa...agggdgaagggcagfffgagfffffaagfffgagfffffaagfffgaafffffaaffgggaaaaaaacgggggaaaaaaaa..agdggcaacccaagfffgagfffffaagfffgigfffffaagffffhhfffffaaffggfiiiiiiaaggggfiiiiiiia..agfffcaacccagfffffagfffffaagffffffffffcaagfffffffffccaafgffffffffgaaffdffffffffga.aaggggaaaaccaggggfcaggdgggaaggdgggggggccaagggcgggggcccaacggggggggggaaggcggggggdggaaaacccccaaaaaaccccccaccbcccaaccbccccccccaaacccbcccccccaaacccccccccccaaccbcccccccccaa.aaccccaa...aacccccaacbcccaaacbcccccccaaaacccbccccccaaaaccccccccccaaaccbccccccccaa...aaccaaaaaa.aacccaaaaaaaaaaaaaaaaaaaaaa.aaaaaaaaaaaaaaaaaaaccaaaaaaaaaaaaaaaccaa.......aaiiiiiaa.aaaaaiiiiiiiiiiiiiaaiiiiia..aaiiiiaaiiiiiiiiiiaaaaiiiiiiiiiiiiaa..........aiggghaa.....aigggggggggggiaahgggha..aaeggiaahgggggggghiaaahggdgggggggha...........aigggeaa.....aigggggggggggiaahgggeaaaaahdghaahgggdgggggiiaahggggggggggha...........aigggeaa.....aiggxxgggxxggiaahggegiaaaahdgiaahggdgggggggiaahgdggggggggca...........aigggeaa.....aiggxxgggxxggiaahgggggiaaahggeaahggggccgggghaaegggcccccccca...........aigggeaa.....aiggggxxxgggghaahggggggiaahggeaahggggaagggghaaggggcccccccaa...........aigggeaa.....aigggxxxxxggghaaiggggggiaahgggaahggggaagggghaaggggaaaaaaaa............aigggeaa.....aigggxxxxxggghaaggggggggiiggggaadggggaagggghaaggggiiiiiiia............aggggcaa.....ahgggxgggxggghaaggggggggggggggaagdgggaaggggdaafgggggggggha...........aaggggaaa.....agggggggggggggaagggggaagggggggaagggggaagggdhaacggggggggghaa..........ahggggaa......agggggggggggggaagggggaaggggggdaagggggaagefggaacccccccgfffiaa.........agdgggaa.....aagggggcccgggggaaggedgaagggggdgaaggggfaagffffaaaccccccgffffia.........agfdfgaaaaaaaaggggfgaaafdgggaaffffgaacccgffgaagfgffaagffffaaaaaaaaagffffga.........agffdfhhhhhhaagffffgaaaffdddaaffffgaaaccgffgaagfffghhfffffaaghhhhhhfffffga.........agffffffffffaagffffgaaaffffgaaffffgaaaacgffgaagffffffffffgaagffffffffffdga.........agffffffffdfaagfffdgaaaffffgaafffdga..aagffgaagffcffffffgcaagfffffffffffga.........aggggggggdggaagggdggaaagggggaaggdgga..aagcggaagggcggggggcaaaggcgggggggcgga.........acccccccccccaaccccccaaacccccaaccccca..aaccccaaccccccccccaaaaccccccccccccaa..........aaccccccccccaaccccccaaaccccaaccccca..aaccccaacccccccccaa.aacccccccccccaa............aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa...aaaaaaaaaaaaaaaaa..aaaaaaaaaaaaaa......';
  //          a плита    b трещина  c ступень  d крапина  e         f         g лицо    h блик    i кромка   x лицо крипера
  var COLOR = { a: '1d1613', b: '5a1a07', c: '86270a', d: 'a73b07', e: 'ca540a', f: 'ed7110', g: 'fa8816', h: 'fbae31', i: 'fbc446', x: '0d0908' };
  var DEPTH = { a: 3, b: 4.2, c: 4.6, d: 6.5, e: 7, f: 7, g: 7, h: 7, i: 7, x: 3.6 };
  var REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CAM = 190;

  var COMMON = '#version 300 es\nprecision highp float;precision highp int;\n' +
    'uniform float uIntro;\n' +
    // рост столбиков волной слева направо, с лёгким перелётом
    'float grow(vec2 c){float d=c.x/83.*.62+(1.-c.y/40.)*.12;float t=clamp((uIntro-d)/.26,0.,1.);' +
    'float k=t-1.;return t<=0.?0.:1.+2.4*k*k*k+1.4*k*k;}\n';

  var VS = COMMON +
    'layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;\n' +
    'layout(location=2) in vec4 aCell;layout(location=3) in vec4 aCol;\n' +
    'uniform mat3 uRot;uniform vec4 uProj;uniform float uCam,uBurst,uBob;uniform vec3 uHit;\n' +
    'out vec3 vL,vW,vN,vNl;flat out vec2 vC;flat out vec4 vCol;out float vA;flat out float vSeed;\n' +
    'float r(float n){return fract(sin(n*127.1+aCell.w*311.7)*43758.5453);}\n' +
    'mat3 rot(vec3 a,float t){float s=sin(t),c=cos(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,' +
    'o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}\n' +
    'void main(){\n' +
    ' vec2 c=aCell.xy;float h=max(.02,aCell.z*grow(c));\n' +
    ' vec2 ctr=c+.5-vec2(41.5,20.);\n' +
    ' float amt=0.;vec3 off=vec3(0.);mat3 spin=mat3(1.);\n' +
    ' if(uBurst>=0.){\n' +
    '  vec2 dv=ctr-uHit.xy;float dist=length(dv);float power=(exp(-dist*dist/900.)*.85+.15)*mix(.3,1.,r(9.));\n' +
    '  float t0=dist*.006;float up=clamp((uBurst-t0)/.75,0.,1.);up=1.-pow(1.-up,3.);\n' +
    '  float dn=clamp((uBurst-.85-r(1.)*.35-dist*.006)/.85,0.,1.);dn=dn*dn*(3.-2.*dn);\n' +
    '  amt=up*(1.-dn);\n' +
    '  vec3 dir=vec3(dv/(dist+3.)+vec2(r(2.)-.5,r(3.)-.5)*1.1,(r(4.)-.25)*1.7);\n' +
    '  off=dir*amt*power*34.;off.y-=amt*(1.-amt)*3.;\n' +
    '  spin=rot(normalize(vec3(r(5.),r(6.),r(7.))-.5),amt*power*(r(8.)-.5)*13.);\n' +
    ' }\n' +
    ' float hz=mix(h,.55,smoothstep(0.,.25,amt));\n' +
    ' float s=mix(1.004,.96,smoothstep(0.,.1,amt));\n' +
    ' vec3 q=vec3(aPos.xy*.5*s,aPos.z*hz);\n' +
    ' if(amt>0.){vec3 e=uRot*(vec3(ctr,0.)+off);vec2 nd=abs(e.xy*uProj.xy*uCam/(uCam-e.z));q*=1.-smoothstep(.78,.97,max(nd.x,nd.y));}\n' +
    ' vL=vec3(ctr+aPos.xy*.5+vec2(41.5,20.),aPos.z*h);\n' +
    ' vec3 lp=vec3(ctr,0.)+spin*q+off;\n' +
    ' vNl=aNor;vN=uRot*(spin*aNor);vec3 w=uRot*lp;w.y+=uBob;vW=w;vC=c;vCol=aCol;vA=amt;vSeed=aCell.w;\n' +
    ' float z=uCam-w.z;gl_Position=vec4(w.x*uProj.x*uCam,w.y*uProj.y*uCam,(z-uCam)/120.*z,z);\n' +
    '}';

  var FS = COMMON +
    'in vec3 vL,vW,vN,vNl;flat in vec2 vC;flat in vec4 vCol;in float vA;flat in float vSeed;out vec4 o;\n' +
    'uniform sampler2D uMap;uniform mat3 uRot;uniform vec3 uLight;uniform float uCam,uSheen,uHeat,uTime;\n' +
    'float ht(vec2 c){if(c.x<0.||c.y<0.||c.x>=83.||c.y>=40.)return -1.;float v=texelFetch(uMap,ivec2(c),0).r*255.;return v<.5?-1.:v/20.*grow(c);}\n' +
    // тень: идём по клеткам к свету и смотрим, не выше ли сосед
    'float shadow(vec3 p,vec3 l){vec2 c=floor(p.xy);vec2 s=sign(l.xy);vec2 inv=1./max(abs(l.xy),vec2(1e-4));' +
    'vec2 tm=(s*(c-p.xy)+max(s,0.))*inv;float sh=1.;' +
    'for(int i=0;i<16;i++){float t;if(tm.x<tm.y){t=tm.x;tm.x+=inv.x;c.x+=s.x;}else{t=tm.y;tm.y+=inv.y;c.y+=s.y;}' +
    'float z=p.z+l.z*t;if(z>7.6)break;float h=ht(c);if(h>0.&&z>-h)sh=min(sh,clamp((z-h)*1.6/(t*.25+.35)+.6,0.,1.));if(sh<=0.)break;}return sh;}\n' +
    'void main(){\n' +
    ' vec3 alb=pow(vCol.rgb,vec3(2.2));float isFace=vCol.a;vec2 f=vL.xy-vC;\n' +
    ' float g=grow(vC),side=vL.z<0.?-1.:1.,az=abs(vL.z),h=ht(vC);\n' +
    ' vec3 F=vNl;if(abs(F.z)<.5&&vA<.001&&ht(vC+F.xy)>=az-.12)F=vec3(0.,0.,side);\n' +
    ' vec3 n=F;float ao=1.;float edge=0.;\n' +
    ' if(abs(F.z)>.5){\n' +
    '  float L=ht(vC+vec2(-1,0)),R=ht(vC+vec2(1,0)),D=ht(vC+vec2(0,-1)),U=ht(vC+vec2(0,1));\n' +
    '  vec4 dst=vec4(f.x,1.-f.x,f.y,1.-f.y);vec4 dh=vec4(L,R,D,U)-az;\n' +
    '  vec4 oc=clamp(dh/2.5,0.,1.)*pow(1.-dst,vec4(1.6));ao=1.-min(.72,dot(oc,vec4(.5)));\n' +
    '  vec4 b=step(.25,-dh)*(1.-smoothstep(.1,.2,dst))*g;\n' +
    '  n.xy+=vec2(b.y-b.x,b.w-b.z)*.85;edge=max(max(b.x,b.y),max(b.z,b.w));\n' +
    ' }else{\n' +
    '  float nb=ht(vC+F.xy);ao=mix(.38,1.,clamp((az-max(nb,-1.))/3.4,0.,1.));\n' +
    '  if(nb<0.)ao=mix(.75,1.,clamp(az/6.,0.,1.));\n' +
    '  float b=smoothstep(h-.22,h-.1,az)*g;n.z+=b*side*.85;edge=b;\n' +
    ' }\n' +
    ' n=normalize(n);vec3 N=vA>0.?normalize(vN):uRot*n;\n' +
    ' ao=mix(ao,1.,min(1.,vA*4.));\n' +
    ' vec3 V=normalize(vec3(0,0,uCam)-vW),Ld=normalize(uLight);\n' +
    ' float nl=max(dot(N,Ld),0.);\n' +
    ' if(nl>0.&&vA<.02){vec3 ll=transpose(uRot)*Ld;vec3 p=vL+F*.02;p.z*=side;ll.z*=side;nl*=mix(1.,shadow(p,ll),.86*min(g,1.));}\n' +
    // зернистость блока: клетка 4×4 чуть разной яркости
    ' vec2 gr=floor((abs(F.z)>.5?f:vec2(abs(vNl.x)>.5?f.y:f.x,fract(vL.z)))*4.);\n' +
    ' float ns=fract(sin(dot(gr+vC*4.+floor(vL.z)*step(abs(F.z),.5),vec2(12.99,78.23)))*43758.5)-.5;alb*=1.+ns*.08*g+(vSeed-.5)*.08*g;\n' +
    ' vec3 amb=mix(vec3(.26,.13,.08),vec3(.24,.25,.29),N.y*.5+.5);\n' +
    ' vec3 lit=alb*(amb*ao+vec3(1.02,.99,.86)*nl);\n' +
    // тёплый отсвет снизу и холодный контур сзади
    ' lit+=(alb*.9+.012)*vec3(1.5,.55,.16)*max(dot(N,normalize(vec3(.15,-1.,.35))),0.)*ao*.75;\n' +
    ' float fr=pow(1.-max(dot(N,V),0.),3.);lit+=vec3(.30,.40,.58)*fr*max(dot(N,normalize(vec3(.8,.55,-.2))),0.)*.8*ao*(1.-isFace*.8);\n' +
    ' vec3 Hh=normalize(Ld+V);float sp=pow(max(dot(N,Hh),0.),48.);\n' +
    ' lit+=vec3(1.,.6,.16)*sp*(isFace*.2+.04)*step(.001,nl)*ao;lit+=alb*edge*.3*nl;\n' +
    ' float sw=vL.x+vL.y*.7-uSheen;lit+=(alb*.9+vec3(.10,.07,.03)*isFace)*(exp(-sw*sw*.09)*.6)*max(N.z,0.)*g*isFace;\n' +
    // глаза крипера тлеют, пока логотип «злится»
    ' if(vCol.a<-.5&&abs(F.z)>.5)lit+=vec3(1.7,.42,.06)*uHeat;\n' +
    ' vec3 flat_=pow(vCol.rgb,vec3(2.2))*(isFace>.5?1.:.35);\n' +
    ' vec3 c=mix(flat_,lit,clamp(g,0.,1.));float m=max(c.r,max(c.g,c.b));c=mix(c/max(m,1.),min(c,1.),.35);\n' +
    ' o=vec4(pow(max(c,0.),vec3(1./2.2)),1.);\n' +
    '}';

  function init() {
    var cv = document.createElement('canvas');
    cv.className = 'logo3d-cv'; cv.setAttribute('aria-hidden', 'true');
    var gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
    if (!gl) return;

    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link');
    gl.useProgram(pr);
    var U = {};
    ['uIntro', 'uRot', 'uProj', 'uCam', 'uBurst', 'uBob', 'uHit', 'uMap', 'uLight', 'uSheen', 'uHeat', 'uTime'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });

    // куб
    var cube = [], ax, sg;
    for (ax = 0; ax < 3; ax++) for (sg = -1; sg < 2; sg += 2) {
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (p) {
        var v = [0, 0, 0], n = [0, 0, 0];
        v[ax] = sg; v[(ax + 1) % 3] = p[0]; v[(ax + 2) % 3] = p[1]; n[ax] = sg;
        cube.push(v[0], v[1], v[2], n[0], n[1], n[2]);
      });
    }
    function buf(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); }
    function attr(i, n, stride, off, div) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); }
    buf(cube); attr(0, 3, 6, 0, 0); attr(1, 3, 6, 3, 0);

    // клетки (y снизу вверх) и карта высот
    var inst = [], map = new Uint8Array(W * H), count = 0;
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
      var k = MAP.charAt(j * W + i);
      if (k === '.') continue;
      var y = H - 1 - j, c = COLOR[k], rgb = [0, 2, 4].map(function (o) { return parseInt(c.substr(o, 2), 16) / 255; });
      map[y * W + i] = Math.round(DEPTH[k] * 20);
      inst.push(i, y, DEPTH[k], Math.random(), rgb[0], rgb[1], rgb[2], k === 'x' ? -1 : k === 'a' ? 0 : 1);
      count++;
    }
    buf(inst); attr(2, 4, 8, 0, 1); attr(3, 4, 8, 4, 1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, W, H, 0, gl.RED, gl.UNSIGNED_BYTE, map);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.uniform1i(U.uMap, 0); gl.uniform1f(U.uCam, CAM);
    gl.enable(gl.DEPTH_TEST);
    box.appendChild(cv);
    // сразу после выкладки браузер может получить старый style.css — тогда лучше обычная картинка
    if (getComputedStyle(cv).position !== 'absolute') throw new Error('старые стили');

    var maxDpr = 2, unit = 1;
    function resize() {
      var iw = img.offsetWidth, cw = cv.clientWidth, ch = cv.clientHeight, d = Math.min(devicePixelRatio || 1, maxDpr);
      if (!iw || !cw) return;
      unit = iw / W;
      var w = Math.round(cw * d), h = Math.round(ch * d);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform4f(U.uProj, 2 * unit / cw, 2 * unit / ch, 0, 0);
    }

    var S = { yaw: 0, pitch: 0, vy: 0, vp: 0, mx: 0, my: 0, lx: 0, ly: 0, burst: -1, hit: [0, 0], heat: 0, sheen: -80, drag: null };
    var t0 = 0, last = 0, raf = 0, visible = true, slow = 0, frames = 0, alive = true;
    var REST_YAW = -0.34, REST_PITCH = -0.13;

    function draw(now) {
      raf = 0;
      if (!alive) return;
      if (!t0) { t0 = last = now; }
      var raw = now - last, dt = Math.min(0.033, raw / 1000), t = (now - t0) / 1000; last = now;
      // слабая видеокарта — снижаем чёткость, а не плавность
      if (raw > 0 && raw < 200 && maxDpr > 1) {
        frames++; if (raw > 26) slow++;
        if (frames >= 60) { if (slow > 30) { maxDpr = Math.max(1, maxDpr - 0.5); resize(); } frames = slow = 0; }
      }
      var intro = REDUCE ? 1 : Math.max(0, Math.min(1, (t - 0.35) / 1.7));
      var turn = intro * intro * (3 - 2 * intro);
      S.lx += (S.mx - S.lx) * Math.min(1, dt * 5); S.ly += (S.my - S.ly) * Math.min(1, dt * 5);

      if (!S.drag) {
        var ty = Math.round((S.yaw + S.vy * 0.22) / (Math.PI * 2)) * Math.PI * 2;
        S.vy += ((ty - S.yaw) * 26 - S.vy * 7) * dt; S.yaw += S.vy * dt;
        S.vp += (-S.pitch * 40 - S.vp * 9) * dt; S.pitch += S.vp * dt;
      }
      var idle = REDUCE ? 0 : 1;
      var yaw = (REST_YAW + idle * Math.sin(t * 0.55) * 0.11 + S.lx * 0.2) * turn + S.yaw;
      var pit = (REST_PITCH + idle * Math.sin(t * 0.43 + 1) * 0.035 + S.ly * 0.13) * turn + S.pitch;
      if (S.burst >= 0) { S.burst += dt; if (S.burst > 2.5) S.burst = -1; }
      S.heat += ((S.burst >= 0 || S.drag ? 1 : 0) - S.heat) * Math.min(1, dt * 4);
      var cyc = (t + 4.6) % 8;
      S.sheen = REDUCE || t < 3 ? -80 : cyc * 62 - 40;

      var a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pit), d = Math.sin(pit);
      gl.uniformMatrix3fv(U.uRot, false, [a, d * b, -c * b, 0, c, d, b, -d * a, c * a]);
      gl.uniform1f(U.uIntro, intro); gl.uniform1f(U.uBurst, S.burst);
      gl.uniform3f(U.uHit, S.hit[0], S.hit[1], 0);
      gl.uniform1f(U.uBob, idle * Math.sin(t * 1.05) * 0.6 * turn);
      gl.uniform3f(U.uLight, -0.5 + S.lx * 0.95, 0.72 - S.ly * 0.6, 0.86);
      gl.uniform1f(U.uSheen, S.sheen); gl.uniform1f(U.uHeat, S.heat); gl.uniform1f(U.uTime, t);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
      if (!box.classList.contains('is-3d')) box.classList.add('is-3d');

      var busy = !REDUCE || S.drag || Math.abs(S.vy) + Math.abs(S.vp) + Math.abs(S.pitch) + Math.abs(ty - S.yaw || 0) > 0.002;
      if (busy) kick();
    }
    function kick() { if (!raf && visible && alive && !document.hidden) raf = requestAnimationFrame(draw); }
    function wake() { last = performance.now(); if (!t0) last = 0; kick(); }

    if (!REDUCE && matchMedia('(hover: hover)').matches) addEventListener('pointermove', function (e) {
      if (!visible || e.pointerType === 'touch') return;
      var r = img.getBoundingClientRect();
      S.mx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * 0.5)));
      S.my = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight * 0.6)));
    }, { passive: true });

    box.addEventListener('pointerdown', function (e) {
      if (e.button || S.drag) return;
      S.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, pt: e.timeStamp, far: 0, touch: e.pointerType === 'touch' };
      S.vy = S.vp = 0;
      try { box.setPointerCapture(e.pointerId); } catch (x) {}
      wake();
    });
    box.addEventListener('pointermove', function (e) {
      var g = S.drag; if (!g || g.id !== e.pointerId) return;
      var k = Math.PI / img.offsetWidth, dx = e.clientX - g.px, dy = e.clientY - g.py, dt = Math.max(1, e.timeStamp - g.pt) / 1000;
      g.far = Math.max(g.far, Math.hypot(e.clientX - g.x, e.clientY - g.y));
      S.yaw += dx * k; S.vy = S.vy * 0.4 + dx * k / dt * 0.6;
      if (!g.touch) S.pitch = Math.max(-0.9, Math.min(0.9, S.pitch + dy * k));
      g.px = e.clientX; g.py = e.clientY; g.pt = e.timeStamp; kick();
    });
    function drop(e) {
      var g = S.drag; if (!g || g.id !== e.pointerId) return;
      S.drag = null;
      if (e.timeStamp - g.pt > 80) S.vy = 0;
      S.vy = Math.max(-16, Math.min(16, S.vy));
      if (e.type === 'pointerup' && g.far < 6 && !REDUCE && S.burst < 0 && performance.now() - t0 > 2300) {
        var r = img.getBoundingClientRect();
        S.hit = [(e.clientX - r.left - r.width / 2) / unit, -(e.clientY - r.top - r.height / 2) / unit];
        S.burst = 0;
      }
      wake();
    }
    box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);
    img.draggable = false;

    cv.addEventListener('webglcontextlost', function () { alive = false; box.classList.remove('is-3d'); cv.remove(); });
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) wake(); }).observe(box);
    document.addEventListener('visibilitychange', wake);
    new ResizeObserver(function () { resize(); wake(); }).observe(box);
    resize(); kick();
  }

  function safe() { try { init(); } catch (e) { box.classList.remove('is-3d'); var c = box.querySelector('canvas'); if (c) c.remove(); if (window.console) console.warn('logo3d:', e.message); } }
  if (img.complete) safe(); else { img.addEventListener('load', safe, { once: true }); }
})();
