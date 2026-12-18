import JSZip from 'jszip'
import { CATS, COMPARE, QS, SCALE, SURVEY_INTRO, type CatKey } from '@/lib/customer-satisfaction'

/** 업체 발송용 고객만족 설문지 (Word). 고객이 ☐ 를 ■ 나 V 로 바꿔 회신하면 parseReply 로 읽는다. */
export async function surveyDocx(o: { company: string; year: number; customer: string; product: string }) {
  const X = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
  const F = '<w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="Malgun Gothic" w:cs="Malgun Gothic"/>'
  type Q = { b?: boolean; c?: string; s?: number; bf?: number; af?: number; al?: string }
  const R = (t: string, q: Q = {}) => `<w:r><w:rPr>${F}${q.b ? '<w:b/>' : ''}${q.c ? `<w:color w:val="${q.c}"/>` : ''}<w:sz w:val="${q.s || 18}"/><w:szCs w:val="${q.s || 18}"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`
  const P = (t: string, q: Q = {}) => `<w:p><w:pPr><w:spacing w:before="${q.bf || 0}" w:after="${q.af ?? 40}"/>${q.al ? `<w:jc w:val="${q.al}"/>` : ''}</w:pPr>${t === '' ? '' : R(t, q)}</w:p>`
  const C = (w: number, c?: string, q: { span?: number; fill?: string; va?: string } = {}) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${q.span ? `<w:gridSpan w:val="${q.span}"/>` : ''}${q.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${q.fill}"/>` : ''}<w:vAlign w:val="${q.va || 'center'}"/></w:tcPr>${c || P('')}</w:tc>`
  const TR = (c: string, h?: number) => `<w:tr><w:trPr><w:cantSplit/>${h ? `<w:trHeight w:val="${h}"/>` : ''}</w:trPr>${c}</w:tr>`
  const TB = (g: number[], rows: string) =>
    `<w:tbl><w:tblPr><w:tblW w:w="${g.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="6B7785"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${g.map((x) => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`
  const H = 'EEF3F8'
  const N = '0A2540'
  let b = ''
  b += P(`${o.company} · WR-COP-0302-02 · Rev.3`, { al: 'right', s: 16, c: '5B6B7B' })
  b += P('고객만족 설문조사서', { al: 'center', b: true, s: 36, c: N, bf: 120, af: 60 })
  b += P(`${o.year}년 고객만족도 조사`, { al: 'center', s: 20, c: '5B6B7B', af: 200 })
  b += P(SURVEY_INTRO, { s: 19, af: 160 })
  b += TB([1500, 3450, 1500, 3450],
    TR(C(1500, P('고객사', { b: true, al: 'center' }), { fill: H }) + C(3450, P(o.customer, { b: true })) + C(1500, P('응답일', { b: true, al: 'center' }), { fill: H }) + C(3450, P('        년      월      일')), 420)
    + TR(C(1500, P('응답자', { b: true, al: 'center' }), { fill: H }) + C(3450) + C(1500, P('부서 / 직위', { b: true, al: 'center' }), { fill: H }) + C(3450), 420)
    + TR(C(1500, P('공급 제품', { b: true, al: 'center' }), { fill: H }) + C(8400, P(o.product), { span: 3 }), 420))
  b += P('1. 부문별 만족도', { b: true, s: 22, c: N, bf: 240, af: 60 })
  b += P('각 문항의 해당 칸 ☐ 를 ■ 또는 V 로 표시해 주십시오.', { s: 16, c: '5B6B7B', af: 60 })
  let rows = TR(C(560, P('No', { b: true, al: 'center' }), { fill: H }) + C(4340, P('평가 문항', { b: true, al: 'center' }), { fill: H }) + SCALE.map((s, i) => C(1000, P(s, { b: true, al: 'center', s: 16 }) + P(`(${i + 1})`, { al: 'center', s: 16 }), { fill: H })).join(''), 460)
  let n = 0
  for (const cat of CATS) {
    rows += TR(C(9900, P(`${cat.n} 부문`, { b: true, c: 'FFFFFF' }), { span: 7, fill: N }), 340)
    for (const q of QS.filter((x) => x.c === cat.k)) {
      n += 1
      rows += TR(C(560, P(String(n), { al: 'center' })) + C(4340, P(q.t)) + [1, 2, 3, 4, 5].map(() => C(1000, P('☐', { al: 'center', s: 24 }))).join(''), 400)
    }
    rows += TR(C(560) + C(4340, P(`동종업체 대비 ${cat.n} 수준`, { c: '5B6B7B' })) + C(5000, P('☐ 우수          ☐ 동등          ☐ 미흡', { al: 'center' }), { span: 5 }), 400)
  }
  b += TB([560, 4340, 1000, 1000, 1000, 1000, 1000], rows)
  for (const [t, h] of [['2. 불만 및 개선 요청 사항', 2000], ['3. 기타 의견 및 당사에 바라는 점', 1600]] as const) {
    b += P(t, { b: true, s: 22, c: N, bf: 240, af: 60 })
    b += TB([9900], TR(C(9900, P(''), { va: 'top' }), h))
  }
  b += P('작성해 주셔서 감사합니다.', { al: 'center', bf: 240, s: 20, b: true })
  b += P(`회신처: ${o.company} 품질팀    회신 기한:        년      월      일`, { al: 'center', s: 18, c: '5B6B7B' })
  b += P('응답 내용은 고객만족 향상 목적 외에는 사용하지 않습니다.', { al: 'center', s: 16, c: '5B6B7B' })
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${b}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="1000" w:bottom="900" w:left="1000" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>')
  zip.file('word/document.xml', doc)
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export interface ParsedReply {
  scores: Record<string, number>
  cmp: Partial<Record<CatKey, string>>
  who?: string
  pos?: string
  date?: string
  c1?: string
  c2?: string
}

/** 당사 Word 설문지로 회신된 파일에서 체크한 응답을 읽는다 */
export async function parseReply(buffer: ArrayBuffer): Promise<ParsedReply | null> {
  const zip = await JSZip.loadAsync(buffer)
  const file = zip.file('word/document.xml')
  if (!file) return null
  const x = new DOMParser().parseFromString(await file.async('string'), 'application/xml')
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
  const text = (el: Element) => [...el.getElementsByTagNameNS(W, 'p')].map((p) => [...p.getElementsByTagNameNS(W, 't')].map((t) => t.textContent).join('')).join('\n').trim()
  const marked = (t: string) => {
    const v = t.replace(/\s/g, '')
    return v !== '' && v !== '☐'
  }
  const cells = (row: Element) => [...row.childNodes].filter((node): node is Element => node.nodeType === 1 && (node as Element).localName === 'tc')
  const out: ParsedReply = { scores: {}, cmp: {} }
  for (const tr of x.getElementsByTagNameNS(W, 'tr')) {
    const tc = cells(tr)
    const t = tc.map(text)
    if (tc.length === 7 && /^\d{1,2}$/.test(t[0])) {
      const q = QS[Number(t[0]) - 1]
      if (!q) continue
      const hit = [2, 3, 4, 5, 6].filter((i) => marked(t[i]))
      if (hit.length === 1) out.scores[q.id] = hit[0] - 1
      continue
    }
    if (tc.length === 3 && t[1].startsWith('동종업체 대비')) {
      const cat = CATS.find((c) => t[1].includes(`${c.n} 수준`))
      if (!cat) continue
      const chosen = COMPARE.filter((label) => {
        const at = t[2].indexOf(label)
        if (at < 0) return false
        const before = t[2].slice(0, at).replace(/\s+$/, '')
        const mark = before.slice(-1)
        return mark && mark !== '☐' && !COMPARE.some((other) => before.endsWith(other))
      })
      if (chosen.length === 1) out.cmp[cat.k] = chosen[0]
      continue
    }
    for (let i = 0; i < t.length - 1; i += 1) {
      if (t[i] === '응답자' && t[i + 1]) out.who = t[i + 1]
      if (t[i] === '부서 / 직위' && t[i + 1]) out.pos = t[i + 1]
      if (t[i] === '응답일') {
        const m = t[i + 1].match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
        if (m) out.date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
      }
    }
  }
  const singles: string[] = []
  for (const table of x.getElementsByTagNameNS(W, 'tbl')) {
    const rows = [...table.childNodes].filter((node): node is Element => node.nodeType === 1 && (node as Element).localName === 'tr')
    if (rows.length === 1) {
      const tc = cells(rows[0])
      if (tc.length === 1) singles.push(text(tc[0]))
    }
  }
  if (singles[0]) out.c1 = singles[0]
  if (singles[1]) out.c2 = singles[1]
  return out
}
