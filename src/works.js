// Everi Labs O&P AI Software workflow & outcome cards, mapped to the point-cloud
// prosthetic arm (scroll 0.22–0.56) and point-cloud prosthetic leg (scroll 0.62–1.00).

function escXml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function makeEveriPlate({ tag, title, metric, subtitle, motif }) {
  const sTag = escXml(tag.toUpperCase())
  const sTitle = escXml(title)
  const sMetric = escXml(metric)
  const sSub = escXml(subtitle)

  const motifs = {
    intake: `
      <rect x="440" y="96" width="296" height="390" rx="20" fill="#ffffff" stroke="#d5e9fe" stroke-width="2"/>
      <rect x="472" y="138" width="128" height="14" rx="7" fill="#0068b8" fill-opacity="0.16"/>
      <rect x="472" y="172" width="230" height="44" rx="10" fill="#f5f8fc" stroke="#e2ecf7"/>
      <rect x="472" y="232" width="230" height="44" rx="10" fill="#f5f8fc" stroke="#e2ecf7"/>
      <rect x="472" y="292" width="230" height="68" rx="10" fill="#eef6ff" stroke="#a0c9ed"/>
      <circle cx="496" cy="326" r="10" fill="#0068b8"/>
      <rect x="518" y="318" width="150" height="10" rx="5" fill="#0068b8" fill-opacity="0.5"/>
      <rect x="518" y="336" width="108" height="8" rx="4" fill="#6ba9db" fill-opacity="0.45"/>`,
    eligibility: `
      <circle cx="585" cy="280" r="150" fill="none" stroke="#a0c9ed" stroke-width="1.5" stroke-dasharray="6 8"/>
      <circle cx="585" cy="280" r="106" fill="#eef6ff" stroke="#0068b8" stroke-width="1.5" stroke-opacity="0.35"/>
      <path d="M542 280 L572 310 L634 246" fill="none" stroke="#0068b8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
    capture: `
      <g stroke="#0068b8" stroke-linecap="round">
        <line x1="450" y1="280" x2="450" y2="280" stroke-width="8"/>
        <line x1="478" y1="240" x2="478" y2="320" stroke-width="8" stroke-opacity="0.35"/>
        <line x1="506" y1="196" x2="506" y2="364" stroke-width="8" stroke-opacity="0.55"/>
        <line x1="534" y1="224" x2="534" y2="336" stroke-width="8" stroke-opacity="0.75"/>
        <line x1="562" y1="162" x2="562" y2="398" stroke-width="8"/>
        <line x1="590" y1="205" x2="590" y2="355" stroke-width="8" stroke-opacity="0.8"/>
        <line x1="618" y1="180" x2="618" y2="380" stroke-width="8" stroke-opacity="0.65"/>
        <line x1="646" y1="230" x2="646" y2="330" stroke-width="8" stroke-opacity="0.45"/>
        <line x1="674" y1="258" x2="674" y2="302" stroke-width="8" stroke-opacity="0.3"/>
      </g>`,
    denials: `
      <rect x="440" y="130" width="290" height="320" rx="18" fill="#0e1d3a"/>
      <path d="M482 370 L542 325 L600 342 L688 212" fill="none" stroke="#6ba9db" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="688" cy="212" r="9" fill="#ffffff" stroke="#0068b8" stroke-width="4"/>
      <rect x="478" y="168" width="120" height="12" rx="6" fill="#ffffff" fill-opacity="0.22"/>`,
    audit: `
      <rect x="458" y="128" width="256" height="330" rx="18" fill="#ffffff" stroke="#0068b8" stroke-opacity="0.25" stroke-width="2"/>
      <path d="M510 218 L530 238 L572 194" fill="none" stroke="#0068b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="594" y="210" width="90" height="12" rx="6" fill="#121317" fill-opacity="0.16"/>
      <path d="M510 292 L530 312 L572 268" fill="none" stroke="#0068b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="594" y="284" width="76" height="12" rx="6" fill="#121317" fill-opacity="0.16"/>
      <path d="M510 366 L530 386 L572 342" fill="none" stroke="#0068b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="594" y="358" width="84" height="12" rx="6" fill="#121317" fill-opacity="0.16"/>`,
    lifecycle: `
      <g fill="none" stroke="#0068b8">
        <circle cx="580" cy="285" r="142" stroke-opacity="0.18" stroke-width="2"/>
        <circle cx="580" cy="285" r="96" stroke-opacity="0.35" stroke-width="2"/>
        <circle cx="580" cy="285" r="48" fill="#0068b8" fill-opacity="0.12" stroke-width="2.5"/>
      </g>
      <circle cx="580" cy="143" r="10" fill="#0068b8"/>
      <circle cx="722" cy="285" r="10" fill="#3588ca"/>
      <circle cx="580" cy="427" r="10" fill="#0e1d3a"/>`,
  }

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f7fbff"/>
          <stop offset="55%" stop-color="#e8f3fe"/>
          <stop offset="100%" stop-color="#d5e9fe"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#bg)"/>
      ${motifs[motif] || motifs.intake}
      <rect x="52" y="64" width="28" height="10" rx="5" fill="#0068b8"/>
      <text x="92" y="75" fill="#45474e" font-family="IBM Plex Sans, Inter, sans-serif" font-size="17" letter-spacing="2.2">${sTag}</text>
      <text x="52" y="255" fill="#0068b8" font-family="Inter, sans-serif" font-weight="500" font-size="86" letter-spacing="-3">${sMetric}</text>
      <text x="52" y="314" fill="#45474e" font-family="Inter, sans-serif" font-size="22">${sSub}</text>
      <text x="52" y="528" fill="#121317" font-family="Inter, sans-serif" font-weight="500" font-size="42" letter-spacing="-1.4">${sTitle}</text>
    </svg>
  `.trim())}`
}

export const EVERI_CARDS = [
  {
    id: 'intake',
    num: '01',
    indexLabel: '001',
    source: 'arm',
    side: 'left',
    col: 0,
    row: 0,
    scrollStop: 0.36,
    scrollStart: 0.14,
    scrollPeak: 0.34,
    scrollEnd: 0.56,
    eyebrow: '01 · Automated Intake',
    title: 'Automated O&P Intake',
    kind: 'Referral & Medicare Extraction',
    metric: '94%',
    metricLabel: 'Less manual re-entry',
    shortDesc: 'Drop in a referral and Everi extracts clinical details, links the patient, and flags missing Medicare documentation automatically.',
    desc: 'Drop in a referral and Everi extracts clinical and demographic details, links the patient record, drafts the physician letter, and flags any missing Medicare LCD documentation before the first evaluation — flowing cleanly across the entire O&P lifecycle without re-entry.',
    url: 'https://www.everilabs.com',
    thumb: makeEveriPlate({ tag: '01 · Intake', title: 'Automated Intake', metric: '94%', subtitle: 'Less manual chart entry', motif: 'intake' }),
    gallery: [
      makeEveriPlate({ tag: 'Referral Parsing', title: 'Structured Intake', metric: '0.8s', subtitle: 'Clinical extraction time', motif: 'intake' }),
      makeEveriPlate({ tag: 'Physician Letters', title: 'Zero Re-Entry', metric: '100%', subtitle: 'Synced across O&P forms', motif: 'lifecycle' }),
    ],
  },
  {
    id: 'eligibility',
    num: '02',
    indexLabel: '002',
    source: 'arm',
    side: 'left',
    col: 1,
    row: 0,
    scrollStop: 0.38,
    scrollStart: 0.16,
    scrollPeak: 0.36,
    scrollEnd: 0.58,
    eyebrow: '02 · Eligibility Check',
    title: 'Eligibility & L-Code Check',
    kind: 'Payer Verification Engine',
    metric: '100%',
    metricLabel: 'Pre-visit payer checks',
    shortDesc: 'Instant payer verification and prosthetic L-code coverage validation surface medical necessity rules before fitting.',
    desc: 'Every upper- and lower-limb prosthetic claim depends on precise L-code justification and payer policy alignment. Everi verifies active eligibility and surfaces required functional level (K-level) notes upfront so clinicians never get blindsided weeks later.',
    url: 'https://www.everilabs.com',
    thumb: makeEveriPlate({ tag: '02 · Eligibility', title: 'Eligibility Check', metric: '100%', subtitle: 'Real-time L-code validation', motif: 'eligibility' }),
    gallery: [
      makeEveriPlate({ tag: 'Coverage Rules', title: 'Eligibility Check', metric: '100%', subtitle: 'Verified prior to fitting', motif: 'eligibility' }),
      makeEveriPlate({ tag: 'Policy Guardrails', title: 'Medical Necessity', metric: '0', subtitle: 'Surprise payer exclusions', motif: 'audit' }),
    ],
  },
  {
    id: 'evaluation',
    num: '03',
    indexLabel: '003',
    source: 'arm',
    side: 'left',
    col: 0,
    row: 1,
    scrollStop: 0.40,
    scrollStart: 0.18,
    scrollPeak: 0.38,
    scrollEnd: 0.60,
    eyebrow: '03 · Clinical Capture',
    title: 'Finish Notes in the Room',
    kind: 'Ambient O&P Documentation',
    metric: '3.2×',
    metricLabel: 'Faster clinical charting',
    shortDesc: 'Everi captures the clinical evaluation and drafts structured, payer-ready O&P documentation as the visit happens.',
    desc: 'Trained specifically for Prosthetics and Orthotics workflows, Everi translates clinical evaluations, socket fit observations, and gait assessments into structured, compliant clinical notes in real time — returning hours to practitioners every day.',
    url: 'https://www.everilabs.com',
    thumb: makeEveriPlate({ tag: '03 · Evaluation', title: 'Evaluation Capture', metric: '3.2×', subtitle: 'Faster visit documentation', motif: 'capture' }),
    gallery: [
      makeEveriPlate({ tag: 'Ambient Capture', title: 'Finish in the Room', metric: '3.2×', subtitle: 'Faster clinical charting', motif: 'capture' }),
      makeEveriPlate({ tag: 'Structured Notes', title: 'Payer-Ready Output', metric: 'HIPAA', subtitle: 'SOC 2 & BAA ready', motif: 'intake' }),
    ],
  },
  {
    id: 'denials',
    num: '04',
    indexLabel: '004',
    source: 'arm',
    side: 'left',
    col: 1,
    row: 1,
    scrollStop: 0.42,
    scrollStart: 0.20,
    scrollPeak: 0.40,
    scrollEnd: 0.62,
    eyebrow: '04 · Denial Prevention',
    title: 'Slash First-Pass Denials',
    kind: 'Pre-Submission Gap Detection',
    metric: '-68%',
    metricLabel: 'Documentation denials',
    shortDesc: 'Catch missing physician notes, K-level justifications, and documentation gaps before the claim packet ever goes out.',
    desc: 'Before any prosthetic or orthotic claim leaves your clinic, Everi cross-checks physician signatures, face-to-face notes, K-level justification, and delivery receipts — flagging every gap while there is still time to fix it.',
    url: 'https://www.everilabs.com',
    thumb: makeEveriPlate({ tag: '04 · Outcomes', title: 'Slash Denials', metric: '-68%', subtitle: 'Fewer first-pass denials', motif: 'denials' }),
    gallery: [
      makeEveriPlate({ tag: 'Pre-Claim Audit', title: 'Slash First-Pass Denials', metric: '-68%', subtitle: 'Gaps caught pre-submission', motif: 'denials' }),
      makeEveriPlate({ tag: 'Reimbursement Speed', title: 'Clean Claim Rate', metric: '98.4%', subtitle: 'First-pass acceptance', motif: 'eligibility' }),
    ],
  },
  {
    id: 'audits',
    num: '05',
    indexLabel: '005',
    source: 'leg',
    side: 'right',
    col: 0,
    row: 0,
    scrollStop: 0.88,
    scrollStart: 0.66,
    scrollPeak: 0.86,
    scrollEnd: 1.10,
    eyebrow: '05 · Audit Defense',
    title: 'Ready Before Audits Land',
    kind: 'RAC & SMRC Packet Assembly',
    metric: '< 5m',
    metricLabel: 'Audit packet assembly',
    shortDesc: 'Map RAC and SMRC requests directly to clinical records and assemble complete response packets in minutes.',
    desc: 'When a Medicare RAC, SMRC, or TPE audit arrives, Everi maps every requested document against your existing clinical chart, highlights any missing signatures, and compiles a clean, indexed audit defense packet in minutes.',
    url: 'https://www.everilabs.com',
    thumb: makeEveriPlate({ tag: '05 · Audits', title: 'Audit Defense', metric: '< 5m', subtitle: 'RAC & SMRC packet build', motif: 'audit' }),
    gallery: [
      makeEveriPlate({ tag: 'RAC & SMRC', title: 'Be Ready for Audits', metric: '< 5m', subtitle: 'Complete packet assembly', motif: 'audit' }),
      makeEveriPlate({ tag: 'Compliance', title: 'Traceable Records', metric: '100%', subtitle: 'Mapped to payer criteria', motif: 'denials' }),
    ],
  },
  {
    id: 'lifecycle',
    num: '06',
    indexLabel: '006',
    source: 'leg',
    side: 'right',
    col: 0,
    row: 1,
    scrollStop: 0.92,
    scrollStart: 0.70,
    scrollPeak: 0.90,
    scrollEnd: 1.14,
    eyebrow: '06 · Full Lifecycle',
    title: 'From Intake to Claim',
    kind: 'Prosthetics & Orthotics AI',
    metric: '1',
    metricLabel: 'Unified O&P platform',
    shortDesc: 'Secure AI infrastructure purpose-built for prosthetics and orthotics clinics — unifying clinical precision with reimbursement.',
    desc: 'From the first referral to final reimbursement and post-payment audit protection, Everi Labs handles the heavy administrative lifting so O&P clinicians stay focused on mobility, fit, and human outcomes.',
    url: 'https://www.everilabs.com',
    thumb: makeEveriPlate({ tag: '06 · Platform', title: 'From Intake to Claim', metric: 'O&P', subtitle: 'End-to-end AI lifecycle', motif: 'lifecycle' }),
    gallery: [
      makeEveriPlate({ tag: 'Everi Platform', title: 'From Intake to Claim', metric: 'O&P', subtitle: 'Unified reimbursement AI', motif: 'lifecycle' }),
      makeEveriPlate({ tag: 'Clinic Velocity', title: 'Built for Clinicians', metric: '24/7', subtitle: 'Always audit-ready', motif: 'capture' }),
    ],
  },
]
