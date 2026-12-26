import sharp from 'sharp';

// Purely synthetic meter faces, known readings, no customer data or image files.
const faces = {
  electric: {whole:'01386', fraction:'7', unit:'kWh', label:'ELECTRIC METER', accent:'#b8631d'},
  water: {whole:'00128', fraction:'056', unit:'m³', label:'WATER METER', accent:'#17659a'}
};

function register({whole, fraction}, width) {
  const step = width / (whole.length + fraction.length);
  return [...whole + fraction].map((digit,i) => {
    const decimal = i >= whole.length;
    const x = i * step;
    return `<rect x="${x+1}" width="${step-2}" height="106" rx="3" fill="${decimal ? '#b42c2d' : '#172330'}"/>
      <text x="${x+step/2}" y="80" font-size="76" fill="white" font-weight="700">${digit}</text>
      ${i === whole.length ? `<circle cx="${x}" cy="99" r="6" fill="#fff"/>` : ''}`;
  }).join('');
}

function dial(x, angle) {
  const ticks = Array.from({length:40},(_,i) =>
    `<path d="M0 -56v${i%4 ? 4 : 10}" transform="rotate(${i*9})" stroke="#273848" stroke-width="2"/>`).join('');
  return `<g transform="translate(${x},486)"><circle r="59" fill="#f5f8fa" stroke="#526c87" stroke-width="2"/>
    ${ticks}<path d="M-6 16L0 -43L6 16Z" transform="rotate(${angle})" fill="#be322b"/><circle r="6" fill="#243548"/></g>`;
}

export async function samplePng(kind) {
  const face = faces[kind];
  const water = kind === 'water';
  const width = water ? 500 : 462;
  const frame = water
    ? `<path d="M-20 253h1040v136H-20z" fill="#225c8a"/>
       <circle cx="500" cy="320" r="311" fill="#2176b4" stroke="#184b75" stroke-width="12"/>
       <circle cx="500" cy="320" r="282" fill="#f8fcff" stroke="#0a436b" stroke-width="9"/>`
    : `<rect x="116" y="42" width="768" height="556" rx="60" fill="#444b50"/>
       <rect x="136" y="62" width="728" height="516" rx="43" fill="#f7f5ec" stroke="#20282c" stroke-width="7"/>
       ${[174,826].flatMap(x=>[100,540].map(y=>`<circle cx="${x}" cy="${y}" r="10" fill="#a7adb2" stroke="#525d63" stroke-width="4"/>`)).join('')}`;
  const bottom = water
    ? [dial(365,60),dial(500,255),dial(635,120)].join('')
    : `<rect x="280" y="444" width="440" height="27" rx="7" fill="#313b44"/>
       <rect x="294" y="452" width="412" height="11" fill="#adb2ae"/><rect x="547" y="452" width="40" height="11" fill="#bb3934"/>
       <text x="500" y="526" font-size="27">220 V   ·   5(20) A   ·   50 Hz</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="640" viewBox="0 0 1000 640">
    <rect width="1000" height="640" fill="${water ? '#d0e1ea' : '#e6e2d9'}"/>
    <g font-family="Arial, sans-serif" text-anchor="middle" fill="#22313c">${frame}
      <text x="500" y="157" font-size="32" letter-spacing="3" font-weight="700" fill="${face.accent}">${face.label}</text>
      <path d="M370 183H630" stroke="${face.accent}" stroke-width="4"/>
      <g transform="translate(${500-width/2},225)">
        <rect x="-6" y="-6" width="${width+12}" height="118" rx="8" fill="#828a91"/>
        ${register(face,width)}
      </g>
      <text x="500" y="404" font-size="49" font-weight="700">${face.unit}</text>
      ${bottom}
    </g>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
