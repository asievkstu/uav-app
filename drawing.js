// Схема борта в трёх проекциях — перенесена из макета (Gemini, code_artifact.html) без изменения геометрии.
// Зоны: data-z — узлы из data/airframe.json; подписи размеров (id svgDim*) подставляет airframe.js.
(function (root) {
  root.DRAWING = {
    side: `          <svg viewBox="0 0 640 162" aria-label="Вид сбоку БПЛА высокоплана">
<g stroke="#94a3b8" stroke-width="0.75" fill="none">
<line x1="48" y1="108" x2="48" y2="148" stroke-dasharray="2,2" />
<line x1="526" y1="76" x2="526" y2="148" stroke-dasharray="2,2" />
<line x1="48" y1="143" x2="526" y2="143" />
<path d="M 48,143 L 53,141 M 48,143 L 53,145 M 526,143 L 521,141 M 526,143 L 521,145" />
<line x1="526" y1="16" x2="578" y2="16" stroke-dasharray="2,2" />
<line x1="526" y1="106" x2="578" y2="106" stroke-dasharray="2,2" />
<line x1="572" y1="16" x2="572" y2="106" />
<path d="M 572,16 L 570,21 M 572,16 L 574,21 M 572,106 L 570,101 M 572,106 L 574,101" />
</g>
<rect x="242" y="136" width="90" height="12" rx="2" fill="#fbfcfd" />
<text id="svgDimLength" x="287" y="145" text-anchor="middle" font-size="8" fill="#64748b" font-weight="600">L = 1,85 м</text>
<text id="svgDimHeight" x="582" y="63" font-size="8" fill="#64748b" font-weight="600">H = 0,56 м</text>
<line x1="210" y1="10" x2="210" y2="133" stroke="#94a3b8" stroke-width="0.9" stroke-dasharray="3,2" />
<text x="214" y="18" font-size="8.5" fill="#64748b" font-weight="500">ЦТ</text>
<g class="uav-zone-outline" data-z="fuselage">
<path class="outline-shape" d="M 48,66 C 58,52 95,48 152,48 L 244,48 L 480,64 L 526,68 L 526,76 L 476,84 L 312,106 L 104,106 C 68,106 50,94 48,80 Z" stroke-linejoin="round" />
</g>
<g class="uav-zone" data-z="tail">
<polygon class="zone-shape" points="478,66 508,16 526,16 526,74" stroke-linejoin="round" />
<line class="zone-line" x1="513" y1="16" x2="513" y2="70" stroke-width="0.9" />
<rect class="zone-shape" x="498" y="68" width="54" height="6" rx="2" />
<text class="zone-label" x="498" y="21" text-anchor="end" font-size="8.5">оперение, рули</text>
<line x1="490" y1="24" x2="504" y2="32" stroke="#94a3b8" stroke-width="0.8" />
</g>
<g class="uav-zone" data-z="wing">
<path class="zone-shape" d="M 152,48 Q 190,34 244,44 L 244,49 L 152,49 Z" />
<text class="zone-label" x="180" y="34" font-size="8.5">крыло</text>
</g>
<g class="uav-zone" data-z="engine">
<path class="zone-shape-soft" d="M 38,24 C 42,24 43,48 41,72 C 43,96 42,120 38,120 C 35,120 35,96 37,72 C 35,48 35,24 38,24 Z" />
<path class="zone-shape" d="M 48,65 C 54,54 74,50 100,49 L 100,104 C 74,103 54,95 48,81 Z" />
<text class="zone-label-inner" x="74" y="80" text-anchor="middle" font-size="8.5">ДВС</text>
</g>
<g class="uav-zone" data-z="fuel">
<rect class="zone-shape" x="104" y="52" width="136" height="22" rx="2" />
<text class="zone-label-inner" x="172" y="66" text-anchor="middle" font-size="8.5">топливный бак</text>
</g>
<g class="uav-zone" data-z="power">
<rect class="zone-shape" x="104" y="77" width="42" height="25" rx="2" />
<text class="zone-label-inner" x="125" y="92" text-anchor="middle" font-size="8.5">АКБ</text>
</g>
<g class="uav-zone" data-z="recovery">
<rect class="zone-shape" x="150" y="77" width="90" height="25" rx="2" />
<text class="zone-label-inner" x="195" y="88" text-anchor="middle" font-size="8">парашют + подушка</text>
<text class="zone-label-inner" x="195" y="98" text-anchor="middle" font-size="8">у ЦТ</text>
</g>
<g class="uav-zone" data-z="avionics">
<rect class="zone-shape" x="245" y="53" width="144" height="21" rx="2" />
<text class="zone-label-inner" x="317" y="66" text-anchor="middle" font-size="8.5">авионика, навигация</text>
</g>
<g class="uav-zone" data-z="payload">
<rect class="zone-shape" x="245" y="77" width="54" height="25" rx="2" />
<text class="zone-label-inner" x="272" y="92" text-anchor="middle" font-size="8.5">камера</text>
<rect class="zone-shape-soft" x="252" y="106" width="40" height="4" rx="1" />
<line x1="272" y1="110" x2="272" y2="125" stroke="#94a3b8" stroke-width="0.8" />
<text class="zone-label" x="272" y="133" text-anchor="middle" font-size="8">окно камеры в нижней обшивке</text>
</g>
<g class="uav-zone" data-z="wiring">
<rect class="zone-shape-soft" x="116" y="109" width="128" height="4.5" rx="1.5" />
<text class="zone-label" x="180" y="122" text-anchor="middle" font-size="8">жгут проводки, разъёмы</text>
</g>
<g class="uav-zone" data-z="ice">
<path class="zone-shape-soft" d="M 150,49 Q 152,42 162,40 L 165,43 Q 157,45 156,49 Z" />
<path class="zone-shape-soft" d="M 478,66 L 508,16 L 512,16 L 483,66 Z" />
<text class="zone-label" x="132" y="40" text-anchor="end" font-size="8">обогрев (ПОС)</text>
<line x1="134" y1="38" x2="152" y2="43" stroke="#94a3b8" stroke-width="0.7" />
</g>
<g class="uav-zone" data-z="servos">
<rect class="zone-shape" x="515" y="40" width="8" height="8" rx="1.5" />
<rect class="zone-shape" x="505" y="59" width="8" height="7" rx="1.5" />
<text class="zone-label" x="602" y="36" text-anchor="end" font-size="7.5">сервоприводы</text>
<line x1="560" y1="38" x2="523" y2="44" stroke="#94a3b8" stroke-width="0.7" />
</g>
<g class="uav-zone" data-z="comms">
<rect class="zone-shape-soft" x="424" y="51" width="5" height="10" rx="1" />
<rect class="zone-shape-soft" x="454" y="53" width="5" height="10" rx="1" />
<text class="zone-label" x="422" y="45" text-anchor="end" font-size="8">антенны</text>
</g>
</svg>`,
    top: `          <svg viewBox="0 0 640 206" aria-label="Вид сверху БПЛА высокоплана">
<g stroke="#94a3b8" stroke-width="0.75" fill="none">
<line x1="66" y1="14" x2="22" y2="14" stroke-dasharray="2,2" />
<line x1="66" y1="184" x2="22" y2="184" stroke-dasharray="2,2" />
<line x1="27" y1="14" x2="27" y2="184" />
<path d="M 27,14 L 25,19 M 27,14 L 29,19 M 27,184 L 25,179 M 27,184 L 29,179" />
<line x1="48" y1="118" x2="48" y2="198" stroke-dasharray="2,2" />
<line x1="532" y1="99" x2="532" y2="198" stroke-dasharray="2,2" />
<line x1="48" y1="194" x2="532" y2="194" />
<path d="M 48,194 L 53,192 M 48,194 L 53,196 M 532,194 L 527,192 M 532,194 L 527,196" />
</g>
<text id="svgDimSpan" x="18" y="99" text-anchor="middle" font-size="8" fill="#64748b" font-weight="600" transform="rotate(-90 18 99)">B = 3,10 м</text>
<rect x="255" y="187" width="70" height="12" rx="2" fill="#fbfcfd" />
<text id="svgDimTopLength" x="290" y="196" text-anchor="middle" font-size="8" fill="#64748b" font-weight="600">L = 1,85 м</text>
<line x1="192" y1="8" x2="192" y2="186" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="3,2" />
<g class="uav-zone-outline" data-z="fuselage">
<path class="outline-shape" d="M 48,91 C 58,82 88,80 144,80 L 236,80 L 478,90 L 520,90 L 520,108 L 478,108 L 236,118 L 144,118 C 88,118 58,116 48,107 Z" stroke-linejoin="round" />
</g>
<g class="uav-zone" data-z="engine">
<path class="zone-shape-soft" d="M 38,54 C 41,54 42,76 40,99 C 42,122 41,144 38,144 C 35,144 35,122 37,99 C 35,76 35,54 38,54 Z" />
<path class="zone-shape" d="M 48,91 C 56,83 74,81 98,81 L 98,117 C 74,117 56,115 48,107 Z" />
<text class="zone-label-inner" x="72" y="102" text-anchor="middle" font-size="8.5">ДВС</text>
</g>
<g class="uav-zone" data-z="power">
<rect class="zone-shape" x="103" y="88" width="22" height="22" rx="2" />
<text class="zone-label-inner" x="114" y="102" text-anchor="middle" font-size="7.5">АКБ</text>
</g>
<g class="uav-zone" data-z="fuel">
<rect class="zone-shape" x="128" y="86" width="22" height="26" rx="2" />
<text class="zone-label" x="139" y="72" text-anchor="middle" font-size="7.5">бак</text>
</g>
<g class="uav-zone" data-z="wing">
<polygon class="zone-shape" points="164,14 218,14 232,74 152,74" stroke-linejoin="round" />
<polygon class="zone-shape-soft" points="212,18 220,18 231,68 222,68" />
<text class="zone-label-inner" x="190" y="48" text-anchor="middle" font-size="8.5">консоль</text>
<text class="zone-label" x="235" y="34" font-size="8.5">элерон</text>
<rect class="zone-shape" x="152" y="74" width="80" height="50" />
<text class="zone-label-inner" x="192" y="85" text-anchor="middle" font-size="8">центроплан</text>
<polygon class="zone-shape" points="152,124 232,124 218,184 164,184" stroke-linejoin="round" />
<polygon class="zone-shape-soft" points="222,130 231,130 220,180 212,180" />
<text class="zone-label-inner" x="190" y="156" text-anchor="middle" font-size="8.5">консоль</text>
</g>
<g class="uav-zone" data-z="tail">
<polygon class="zone-shape" points="484,60 526,60 532,99 526,138 484,138 476,99" stroke-linejoin="round" />
<line class="zone-line" x1="517" y1="60" x2="517" y2="138" stroke-width="0.9" />
<text class="zone-label" x="502" y="54" text-anchor="middle" font-size="8.5">стабилизатор</text>
</g>
<g class="uav-zone" data-z="ice">
<polygon class="zone-shape-soft" points="164,14 169,14 157,74 152,74" />
<polygon class="zone-shape-soft" points="152,124 157,124 169,184 164,184" />
<polygon class="zone-shape-soft" points="484,60 489,60 481,99 489,138 484,138 476,99" />
<text class="zone-label" x="150" y="12" text-anchor="end" font-size="7.5">ПОС</text>
</g>
<g class="uav-zone" data-z="servos">
<rect class="zone-shape" x="203" y="36" width="9" height="8" rx="1.5" />
<rect class="zone-shape" x="203" y="154" width="9" height="8" rx="1.5" />
<rect class="zone-shape" x="506" y="72" width="8" height="8" rx="1.5" />
<rect class="zone-shape" x="506" y="118" width="8" height="8" rx="1.5" />
<text class="zone-label" x="560" y="150" text-anchor="middle" font-size="7.5">сервоприводы</text>
<line x1="545" y1="143" x2="514" y2="124" stroke="#94a3b8" stroke-width="0.7" />
</g>
<g class="uav-zone" data-z="wiring">
<line class="zone-line" x1="176" y1="45" x2="176" y2="153" stroke-width="1.3" stroke-dasharray="3,2" />
<line class="zone-line" x1="114" y1="99" x2="350" y2="99" stroke-width="1.2" stroke-dasharray="3,2" />
<rect class="zone-shape-soft" x="172" y="71" width="8" height="5" rx="1" />
<rect class="zone-shape-soft" x="172" y="122" width="8" height="5" rx="1" />
<text class="zone-label" x="148" y="134" text-anchor="end" font-size="7.5">разъёмы</text>
</g>
<g class="uav-zone" data-z="recovery">
<rect class="zone-shape" x="166" y="91" width="52" height="16" rx="2" />
<text class="zone-label-inner" x="192" y="102" text-anchor="middle" font-size="8">люк парашюта</text>
</g>
<g class="uav-zone" data-z="payload">
<rect class="zone-shape" x="246" y="90" width="54" height="18" rx="2" />
<text class="zone-label-inner" x="273" y="102" text-anchor="middle" font-size="8.5">камера</text>
</g>
<g class="uav-zone" data-z="avionics">
<rect class="zone-shape" x="306" y="91" width="66" height="16" rx="2" />
<text class="zone-label-inner" x="339" y="102" text-anchor="middle" font-size="8">авионика</text>
</g>
<g class="uav-zone" data-z="comms">
<circle class="zone-shape-soft" cx="424" cy="99" r="4.5" />
<circle class="zone-shape-soft" cx="452" cy="99" r="3.5" />
<text class="zone-label" x="424" y="85" text-anchor="middle" font-size="8">антенны</text>
</g>
</svg>`,
    front: `          <svg viewBox="0 0 640 144" aria-label="Вид спереди БПЛА высокоплана">
<g stroke="#94a3b8" stroke-width="0.75" fill="none">
<line x1="66" y1="69" x2="66" y2="136" stroke-dasharray="2,2" />
<line x1="574" y1="69" x2="574" y2="136" stroke-dasharray="2,2" />
<line x1="66" y1="132" x2="574" y2="132" />
<path d="M 66,132 L 71,130 M 66,132 L 71,134 M 574,132 L 569,130 M 574,132 L 569,134" />
</g>
<rect x="275" y="125" width="90" height="12" rx="2" fill="#fbfcfd" />
<text id="svgDimFrontSpan" x="320" y="134" text-anchor="middle" font-size="8" fill="#64748b" font-weight="600">B = 3,10 м (S = 1,28 м²)</text>
<g class="uav-zone" data-z="tail">
<polygon class="zone-shape" points="315,36 318,14 322,14 325,36" />
<rect class="zone-shape-soft" x="282" y="36" width="76" height="3.5" rx="1" />
<text class="zone-label" x="331" y="24" font-size="8.5">киль</text>
</g>
<g class="uav-zone" data-z="comms">
<line class="zone-line" x1="305" y1="39" x2="302" y2="25" stroke-width="1.3" />
<circle class="zone-shape-soft" cx="302" cy="24" r="2" />
<text class="zone-label" x="295" y="26" text-anchor="end" font-size="7.5">антенна</text>
</g>
<g class="uav-zone" data-z="wing">
<polygon class="zone-shape" points="295,62 92,65 86,62 66,64 66,69 86,69 295,70" />
<text class="zone-label" x="175" y="57" text-anchor="middle" font-size="8">консоль + элерон</text>
<polygon class="zone-shape" points="345,62 548,65 554,62 574,64 574,69 554,69 345,70" />
<text class="zone-label" x="465" y="57" text-anchor="middle" font-size="8">консоль + элерон</text>
</g>
<g class="uav-zone-outline" data-z="fuselage">
<circle class="outline-shape" cx="320" cy="64" r="26" />
</g>
<g class="uav-zone" data-z="fuel">
<path class="zone-shape" d="M 304,50 A 18,18 0 0,1 336,50 L 336,56 L 304,56 Z" />
<text class="zone-label" x="268" y="45" text-anchor="end" font-size="7.5">бак</text>
<line x1="271" y1="44" x2="306" y2="51" stroke="#94a3b8" stroke-width="0.7" />
</g>
<g class="uav-zone" data-z="recovery">
<rect class="zone-shape" x="311" y="41" width="18" height="8" rx="1.5" />
</g>
<g class="uav-zone" data-z="avionics">
<rect class="zone-shape" x="299" y="59" width="11" height="10" rx="1.5" />
</g>
<g class="uav-zone" data-z="power">
<rect class="zone-shape" x="330" y="59" width="11" height="10" rx="1.5" />
</g>
<g class="uav-zone" data-z="wiring">
<line class="zone-line" x1="292" y1="66" x2="348" y2="66" stroke-width="1.2" stroke-dasharray="2,2" />
<rect class="zone-shape-soft" x="307" y="74" width="26" height="4" rx="1" />
</g>
<g class="uav-zone" data-z="engine">
<circle cx="320" cy="64" r="39" fill="none" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3,2" />
<circle class="zone-shape" cx="320" cy="64" r="7" />
<line x1="354" y1="84" x2="365" y2="92" stroke="#94a3b8" stroke-width="0.9" />
<text class="zone-label" x="368" y="96" font-size="8.5">винт / ДВС</text>
</g>
<g class="uav-zone" data-z="payload">
<rect class="zone-shape-soft" x="311" y="90" width="18" height="5" rx="1" />
<line x1="320" y1="95" x2="320" y2="107" stroke="#94a3b8" stroke-width="0.8" />
<text class="zone-label" x="320" y="117" text-anchor="middle" font-size="8">окно камеры (низ)</text>
</g>
</svg>`
,
    ground: `          <svg viewBox="0 0 640 336" aria-label="Наземная часть: катапульта, НСУ, мачта антенн, кейсы, заправка; оснащение КБ">
<line x1="8" y1="150" x2="632" y2="150" stroke="#94a3b8" stroke-width="1" />
<g class="uav-zone" data-z="launcher">
<polygon class="zone-shape" points="22,140 196,62 202,70 30,148" stroke-linejoin="round" />
<line class="zone-line" x1="60" y1="128" x2="60" y2="150" stroke-width="2" />
<line class="zone-line" x1="150" y1="88" x2="150" y2="150" stroke-width="2" />
<line class="zone-line" x1="120" y1="101" x2="150" y2="150" stroke-width="1.2" />
<rect class="zone-shape" x="64" y="132" width="50" height="14" rx="6" />
<path class="zone-shape-soft" d="M 150,76 L 186,60 L 190,64 L 156,80 Z" />
<path class="zone-shape-soft" d="M 160,66 L 172,74 L 168,76 L 156,70 Z" />
<text class="zone-label-inner" x="89" y="142" text-anchor="middle" font-size="7.5">ресивер</text>
<text class="zone-label" x="100" y="70" text-anchor="middle" font-size="8.5">катапульта</text>
<text class="zone-label" x="100" y="168" text-anchor="middle" font-size="8">пневматическая, рельс</text>
</g>
<g class="uav-zone" data-z="gcs">
<rect class="zone-shape-soft" x="236" y="112" width="150" height="6" rx="1.5" />
<line class="zone-line" x1="246" y1="118" x2="246" y2="150" stroke-width="2" />
<line class="zone-line" x1="376" y1="118" x2="376" y2="150" stroke-width="2" />
<rect class="zone-shape" x="246" y="82" width="46" height="30" rx="2" />
<rect class="zone-shape" x="298" y="82" width="46" height="30" rx="2" />
<rect class="zone-shape" x="350" y="98" width="28" height="14" rx="3" />
<line class="zone-line" x1="364" y1="98" x2="366" y2="90" stroke-width="1.5" />
<rect class="zone-shape" x="262" y="128" width="40" height="20" rx="2" />
<text class="zone-label-inner" x="269" y="100" text-anchor="middle" font-size="7.5">ноутбук</text>
<text class="zone-label-inner" x="321" y="100" text-anchor="middle" font-size="7.5">ноутбук</text>
<text class="zone-label-inner" x="282" y="141" text-anchor="middle" font-size="7">питание</text>
<text class="zone-label" x="372" y="88" font-size="7.5">пульт</text>
<text class="zone-label" x="311" y="70" text-anchor="middle" font-size="8.5">НСУ</text>
<text class="zone-label" x="311" y="168" text-anchor="middle" font-size="8">ноутбуки, пульт, видео, сеть</text>
</g>
<g class="uav-zone" data-z="comms">
<line class="zone-line" x1="428" y1="40" x2="428" y2="150" stroke-width="2.5" />
<line class="zone-line" x1="428" y1="150" x2="412" y2="150" stroke-width="1" />
<line class="zone-line" x1="428" y1="100" x2="410" y2="150" stroke-width="0.9" />
<line class="zone-line" x1="428" y1="100" x2="446" y2="150" stroke-width="0.9" />
<rect class="zone-shape" x="418" y="26" width="20" height="16" rx="2" />
<rect class="zone-shape-soft" x="426" y="12" width="4" height="14" rx="1" />
<text class="zone-label" x="444" y="34" font-size="8">антенны, трекер</text>
<text class="zone-label" x="428" y="168" text-anchor="middle" font-size="8">мачта</text>
</g>
<g class="uav-zone" data-z="cases">
<rect class="zone-shape" x="478" y="120" width="70" height="28" rx="3" />
<rect class="zone-shape" x="484" y="96" width="58" height="22" rx="3" />
<rect class="zone-shape" x="490" y="78" width="46" height="16" rx="3" />
<line class="zone-line" x1="505" y1="120" x2="521" y2="120" stroke-width="2" />
<text class="zone-label-inner" x="513" y="137" text-anchor="middle" font-size="7.5">борт</text>
<text class="zone-label-inner" x="513" y="110" text-anchor="middle" font-size="7.5">НСУ</text>
<text class="zone-label" x="513" y="168" text-anchor="middle" font-size="8">кейсы</text>
</g>
<g class="uav-zone" data-z="refuel">
<rect class="zone-shape" x="568" y="110" width="28" height="38" rx="3" />
<rect class="zone-shape-soft" x="576" y="104" width="10" height="6" rx="1" />
<rect class="zone-shape" x="602" y="128" width="22" height="20" rx="2" />
<path class="zone-line" d="M 613,128 C 613,112 600,104 590,106" fill="none" stroke-width="1.3" />
<text class="zone-label" x="596" y="168" text-anchor="middle" font-size="8">заправка</text>
</g>
<line x1="8" y1="184" x2="632" y2="184" stroke="#cbd5e1" stroke-width="0.8" stroke-dasharray="4,3" />
<text x="12" y="200" font-size="8.5" fill="#64748b" font-weight="600">Оснащение КБ (лаборатория)</text>
<line x1="8" y1="310" x2="632" y2="310" stroke="#94a3b8" stroke-width="1" />
<g class="uav-zone" data-z="kbstand">
<rect class="zone-shape-soft" x="40" y="262" width="200" height="6" rx="1.5" />
<line class="zone-line" x1="50" y1="268" x2="50" y2="310" stroke-width="2" />
<line class="zone-line" x1="230" y1="268" x2="230" y2="310" stroke-width="2" />
<rect class="zone-shape" x="96" y="230" width="56" height="32" rx="3" />
<path class="zone-shape-soft" d="M 160,214 C 164,214 165,232 163,246 C 165,260 164,276 160,276 C 156,276 156,260 158,246 C 156,232 156,214 160,214 Z" />
<rect class="zone-shape" x="60" y="242" width="28" height="20" rx="2" />
<rect class="zone-shape" x="184" y="236" width="44" height="26" rx="2" />
<line class="zone-line" x1="152" y1="246" x2="184" y2="249" stroke-width="1" stroke-dasharray="2,2" />
<text class="zone-label-inner" x="124" y="249" text-anchor="middle" font-size="7.5">ДВС</text>
<text class="zone-label-inner" x="74" y="255" text-anchor="middle" font-size="6.5">тензо</text>
<text class="zone-label-inner" x="206" y="252" text-anchor="middle" font-size="7">контроллер</text>
<text class="zone-label" x="140" y="326" text-anchor="middle" font-size="8">стенд испытаний ДВС, датчики</text>
</g>
<g class="uav-zone" data-z="kbtool">
<rect class="zone-shape" x="360" y="200" width="200" height="30" rx="2" />
<line class="zone-line" x1="380" y1="208" x2="380" y2="224" stroke-width="1.5" />
<line class="zone-line" x1="396" y1="206" x2="396" y2="224" stroke-width="1.5" />
<line class="zone-line" x1="412" y1="210" x2="412" y2="224" stroke-width="1.5" />
<circle class="zone-shape-soft" cx="440" cy="215" r="7" />
<rect class="zone-shape-soft" x="462" y="207" width="16" height="16" rx="2" />
<rect class="zone-shape-soft" x="488" y="209" width="58" height="12" rx="2" />
<rect class="zone-shape-soft" x="340" y="262" width="250" height="6" rx="1.5" />
<line class="zone-line" x1="350" y1="268" x2="350" y2="310" stroke-width="2" />
<line class="zone-line" x1="580" y1="268" x2="580" y2="310" stroke-width="2" />
<rect class="zone-shape" x="356" y="236" width="56" height="26" rx="2" />
<path class="zone-line" d="M 362,254 L 372,246 L 380,252 L 392,242 L 406,250" fill="none" stroke-width="1.1" />
<rect class="zone-shape" x="420" y="242" width="24" height="20" rx="2" />
<rect class="zone-shape" x="452" y="246" width="40" height="16" rx="2" />
<line class="zone-line" x1="500" y1="262" x2="512" y2="240" stroke-width="1.8" />
<rect class="zone-shape" x="520" y="240" width="56" height="22" rx="2" />
<text class="zone-label-inner" x="384" y="244" text-anchor="middle" font-size="6.5">осциллограф</text>
<text class="zone-label-inner" x="432" y="255" text-anchor="middle" font-size="6.5">мульт.</text>
<text class="zone-label-inner" x="472" y="257" text-anchor="middle" font-size="6.5">пайка</text>
<text class="zone-label-inner" x="548" y="254" text-anchor="middle" font-size="6.5">ноутбук</text>
<text class="zone-label" x="460" y="326" text-anchor="middle" font-size="8">рабочее место: инструмент, измерения</text>
</g>
</svg>`
  };
})(this);
