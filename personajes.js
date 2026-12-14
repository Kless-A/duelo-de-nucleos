/* PERSONAJES — edita este archivo para cambiar nombres, estadísticas y habilidades.
   Los 6 personajes salen de las fichas de Alvaro. La tercera habilidad de cada uno es un
   añadido del juego (cada personaje usa 3 botones); puedes cambiarla aquí.

   Campos de cada personaje:
     id     nombre fijo del archivo 3D opcional: models/<id>.glb (ver README)
     n      nombre            role  título (se muestra en la selección)
     img    retrato para la pantalla de selección (carpeta personajes/)
     col    color principal   sec   color secundario (piernas, hombros)   acc  color de brillo
     body   cuerpo: 'box' | 'heavy' | 'round' | 'slim' | 'spiky' | 'cone'
     head   cabeza: 'visor' | 'box' | 'sphere' | 'cone' | 'skull'
     x      adornos (uno o una lista): 'antenna' | 'horns' | 'crown' | 'ears' | 'pads' | 'spikes'
                    | 'wings' | 'tail' | 'bear' | 'bearhelm' (casco de oso) | 'spaulders' (hombreras con púas)
                    | 'phones' | 'chainwrap' (cadenas en los brazos) | 'chainorbit' (cadena que gira)
                    | 'coat' (abrigo) | 'cobra' | 'snake' (serpiente de energía) | 'goldball' (balón dorado)
                    | 'kabuto' (casco samurái) | 'sode' (hombreras samurái) | 'kusazuri' (faldón samurái)
                    | 'bolt' (rayo en la mano izquierda) | 'hair' | 'glasses'
     w      arma: 'axe' | 'katana2' | 'chain' | 'ball' | 'orb'
     wc     color del brillo del arma   wc2  color de la segunda katana   wf  1 = el arma arde (fuego)
     cape   color de la capa (opcional)  capeT 'torn' = capa rasgada   stripe  franja en el pecho (opcional)
     sz     tamaño (1 = normal)
     hp     vida              spd   velocidad al caminar
     dmg    daño del golpe    rng   alcance del golpe   acd  pausa entre golpes (s)
     wt     peso (más peso = lo empujan menos)
     pro    fortalezas (textos)   con  debilidades (textos)

   Rasgos opcionales (para las debilidades):
     def    multiplica el daño que recibe (1.2 = recibe 20% más)
     air    multiplica el daño que recibe de ataques desde el aire (saltos y meteoros)
     cocky  recibe más daño mientras tiene más de la mitad de vida
     rush   recibe más daño si lo golpean mientras ataca o lanza una habilidad
     hot    con menos de 40% de vida: pega y recibe más daño
     emo    con menos de 40% de vida: recibe más daño
     blkm   su guardia se gasta más rápido
     stunm  los aturdimientos le duran más
     chaos  el daño de sus habilidades varía al azar (0.4 = entre 60% y 140%)
     cdv    la recarga de sus habilidades varía al azar (0.35 = entre 65% y 135%)
     cdm    multiplica la recarga de sus habilidades
     tire   segundos de pelea tras los que se cansa (15% menos velocidad y daño)

     ab     3 habilidades. Cada una tiene n (nombre), k (tipo), cd (recarga en s) y sus números:
       shot   proyectil: dmg, spd, r (tamaño), n (cantidad), spr (abanico), slow, stun, pull, range
       dash   carga: dmg, dist, spd          slam   golpe al suelo: dmg, r, wind, kn
       leap   salto al rival: dmg, r, range  heal   curación: amt
       blink  teletransporte detrás del rival: dmg
       armor  menos daño: dur, red (0 a 1)   haste  más velocidad: dur, mul
       rage   más daño: dur, mul             mine   trampa: dmg, r, stun
       spin   giro que daña: dmg, r, dur, pull
       meteor cae sobre el rival: dmg, r, delay
       chain  rayo en cadena: dmg, range, j  beam   rayo recto: dmg, len
       cloud  nube que daña: dps, r, dur, slow
       wave   onda frontal: dmg, r, ang, kn (negativo = atrae)
       drain  mordida que cura: dmg, ls, rng
*/
window.PERSONAJES = [
 {id:'spreen',n:'Spreen',role:'Caballero Obsidiana',img:'personajes/spreen.webp',
  col:0x5c6472,sec:0x23272f,acc:0x4fb8ff,cape:0x2a282e,capeT:'torn',body:'heavy',head:'box',x:['bearhelm','spaulders'],w:'axe',wc:0x7fd8ff,sz:1.12,
  hp:135,spd:4.6,dmg:12,rng:2.6,acd:.6,wt:1.5,blkm:1.7,cocky:1.25,
  pro:['Fuerza 99: el golpe más fuerte del juego','Resistencia 96: mucha vida y casi no lo empujan'],
  con:['Paciencia baja: su guardia se rompe rápido','Exceso de confianza: con más de media vida recibe 25% más daño'],
  ab:[{n:'Hacha Abisal',k:'wave',cd:5,dmg:20,r:4,ang:.8,kn:7,col:0x6fc8ff},
      {n:'Furia del Oso',k:'rage',cd:13,dur:5,mul:1.5},
      {n:'Salto del Oso',k:'leap',cd:8,dmg:15,r:3.5,range:9}]},
 {id:'westcol',n:'Westcol',role:'Guerrero Urbano',img:'personajes/westcol.webp',
  col:0x2b2832,sec:0xc9a227,acc:0xb45cff,body:'box',head:'visor',x:['phones','chainwrap','chainorbit','coat'],w:'chain',sz:1,
  hp:104,spd:6.8,dmg:12,rng:2.3,acd:.36,wt:.9,def:1.1,rush:1.2,
  pro:['Agilidad 95: muy rápido','Impacto 97: golpes cortos y fuertes'],
  con:['Impulsividad: si lo golpean mientras ataca recibe 20% más','Defensa baja: siempre recibe 10% más daño'],
  ab:[{n:'Cadena Sombría',k:'shot',cd:6,dmg:10,spd:22,r:.35,pull:1,range:12,col:0xc77dff},
      {n:'Llama Nocturna',k:'cloud',cd:8,dps:9,r:3,dur:3.5,col:0x9b4dff},
      {n:'Embestida Urbana',k:'dash',cd:3.5,dmg:15,dist:8,spd:30}]},
 {id:'lacobra',n:'La Cobra',role:'Emperador Serpiente',img:'personajes/lacobra.webp',
  col:0x1d2521,sec:0xc9a227,acc:0x3dff7a,cape:0x1f6b3a,body:'round',head:'sphere',x:['cobra','snake','goldball'],sz:1.2,
  hp:114,spd:5,dmg:11,rng:2.3,acd:.44,wt:1.4,hot:1.25,air:1.5,
  pro:['Pasión 99: con poca vida pega 25% más','Ataque 97: golpes y habilidades con mucho daño','El más robusto: mucha vida y lo empujan poco'],
  con:['Calentura rápida: con poca vida también recibe 25% más','Defensa aérea: los saltos y meteoros le hacen 50% más'],
  ab:[{n:'Mordida Letal',k:'drain',cd:6,dmg:16,ls:.6,rng:1.5},
      {n:'Gol Venenoso',k:'shot',cd:4,dmg:14,spd:20,r:.5,slow:2,col:0x7dff6a},
      {n:'Grito de Pasión',k:'rage',cd:12,dur:4,mul:1.4}]},
 {id:'auronplay',n:'AuronPlay',role:'Emperador del Caos',img:'personajes/auronplay.webp',
  col:0xa3242c,sec:0x2b1d1e,acc:0xffc23a,cape:0x8c1d24,body:'heavy',head:'box',x:['kabuto','sode','kusazuri','bolt'],w:'orb',wc:0xff7a2b,wf:1,sz:1.06,
  hp:92,spd:5.2,dmg:10,rng:2.3,acd:.48,wt:1.15,chaos:.4,tire:45,
  pro:['Carisma 99: se protege y aguanta los golpes','Poder 98: rayos y fuego con mucho daño'],
  con:['Sueño temprano: después de 45 s de pelea va 15% más lento y pega menos','Caos incontrolable: el daño de sus habilidades varía al azar'],
  ab:[{n:'Furia Abduscan',k:'chain',cd:8,dmg:14,range:11,j:3,col:0xfff07a},
      {n:'Llama Real',k:'meteor',cd:8.5,dmg:20,r:3,delay:.8,col:0xff7a2b},
      {n:'Aura de Carisma',k:'armor',cd:13,dur:3.5,red:.4}]},
 {id:'rubius',n:'Rubius',role:'Leyenda Multiverso',img:'personajes/rubius.webp',
  col:0xe9e9ef,sec:0x2a2832,acc:0xff3048,cape:0xf2f2f6,body:'slim',head:'visor',x:['bear'],w:'katana2',wc:0xff3048,wc2:0x3aa0ff,sz:.96,
  hp:92,spd:7.6,dmg:9,rng:2.4,acd:.3,wt:.85,stunm:1.6,cdv:.35,
  pro:['Leyenda 99: aparece detrás del rival y corta','Velocidad 98: el más rápido y ataca seguido'],
  con:['Distracción fácil: los aturdimientos le duran 60% más','Energía inestable: sus habilidades recargan a ritmo variable'],
  ab:[{n:'Corte Dimensional',k:'blink',cd:5,dmg:15},
      {n:'Modo Criaturita',k:'haste',cd:11,dur:4,mul:1.45},
      {n:'Tormenta de Katanas',k:'spin',cd:9,dmg:5,r:2.6,dur:1.2}]},
 {id:'davoo',n:'Davoo Xeneize',role:'Oráculo del Balón',img:'personajes/davoo.webp',
  col:0xd8262e,sec:0x24357a,acc:0xffc23a,cape:0x24357a,stripe:0xf4f4f4,body:'slim',head:'sphere',x:['hair','glasses'],w:'ball',wc:0xff8a2a,wf:1,sz:.88,
  hp:96,spd:4.6,dmg:9,rng:2.3,acd:.45,wt:.8,emo:1.25,
  pro:['Precisión 99: disparos de muy largo alcance','Sabiduría 96: lee la jugada y se protege'],
  con:['Emoción extrema: con poca vida recibe 25% más daño','Velocidad baja: de los más lentos','El más flaquito: poca vida y lo empujan lejos'],
  ab:[{n:'Disparo Solar',k:'shot',cd:2.6,dmg:18,spd:24,r:.45,range:24,col:0xffc23a},
      {n:'Visión Táctica',k:'armor',cd:11,dur:4,red:.5},
      {n:'Rayo de Media Cancha',k:'beam',cd:6,dmg:22,len:14,col:0x7ab8ff}]}
];
