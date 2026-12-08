'use client'

import { formatHours, type EduJournal } from '@/lib/education'

/**
 * 교육일지 첨부 양식 (교육일지 · 안전보건은 산업안전보건교육일지). 교육관리시스템_우리하이피_2026.html 의 edForm 을 옮겼다.
 * 교육 내용 쪽(pages)마다 A4 세로 한 장. 사진이 4장 이하면 그 장 안에, 넘으면 사진만 모은 장을 뒤에 붙인다.
 * 인쇄할 때도 같은 모양을 쓰도록 CSS 는 문자열(SHEET_CSS)로 두고, 화면과 인쇄 창에 같이 넣는다.
 */

const COMPANY = '우리하이피(주)'
const SIGNS = ['담당', '부서장', '임원', '대표']
export const KIND_LABELS = [
  '신규채용시 교육 (8시간)',
  '작업내용변경시 교육 (2시간이상)',
  '특별안전보건 교육 (16시간이상)',
  '관리감독자 교육 (년간16시간이상)',
  '근로자정기 (생산직 : 월 2시간이상, 분기 6시간이상 사무직 : 매월1시간이상, 분기 3시간이상)',
]
/** 예전 산업안전보건교육일지의 구분 번호 → 첨부 양식의 번호 */
const OLD_TO_NEW: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 4, 6: 6 }

/** 출력 양식 이름. form: ed(첨부 양식, 기본) · rec(교육훈련기록부, 구양식) · sh(안전보건 교육일지, 구양식) */
export const sheetTitle = (journal: Pick<EduJournal, 'cat' | 'form'>) =>
  journal.form === 'rec' ? '교육훈련기록부' : journal.form === 'sh' ? '안전보건 교육일지' : journal.cat === 'safety' ? '산업안전보건교육일지' : '교육일지'
/** 첨부 양식(ed) 이름 — 출력 양식 탭에 쓴다 */
export const edTitle = (cat: EduJournal['cat']) => (cat === 'safety' ? '산업안전보건교육일지' : '교육일지')

export function kindsOf(journal: EduJournal) {
  if (Array.isArray(journal.kinds)) return journal.kinds
  if (journal.kind) return [OLD_TO_NEW[Number(journal.kind)] ?? 6]
  return journal.cat === 'safety' ? [] : [6]
}
export function kindEtcOf(journal: EduJournal) {
  if (Array.isArray(journal.kinds) || journal.kind) return journal.kindEtc ?? ''
  return journal.cat === 'safety' ? '' : journal.type
}
export function conductorsOf(journal: EduJournal) {
  const conds = (journal.conds ?? []).filter((row) => row.name || row.title || row.place)
  if (conds.length) return conds
  const rows = (journal.conductors ?? []).filter((row) => row.name || row.title || row.place)
    .map((row) => ({ title: row.title ?? '', name: row.name ?? '', place: row.place ?? '' }))
  if (rows.length) return rows
  if (journal.inst || journal.place) return [{ title: '', name: journal.inst, place: journal.place }]
  return [{ title: '', name: '', place: '' }]
}
function dateLine(journal: EduJournal) {
  if (!journal.date) return ''
  const [y, m, d] = journal.date.split('-').map(Number)
  let text = `${y}년 ${m}월 ${d}일`
  if (journal.dateEnd && journal.dateEnd !== journal.date) {
    const [, em, ed] = journal.dateEnd.split('-').map(Number)
    text += ` ~ ${em !== m ? `${em}월 ` : ''}${ed}일`
  }
  if (journal.time) text += ` : ${journal.time.replace(/(\d{1,2})\s*시(?!\s*\d)/g, '$1시 00분')}`
  if (journal.hours) text += ` (${Math.round(journal.hours * 60)}분/${formatHours(journal.hours)}HR)`
  return text
}

const photoUrl = (fileId: string) => `/api/files/${fileId}`

function Check({ on }: { on: boolean }) {
  return <span className="ck">{on ? '✓' : ''}</span>
}

function Figures({ photos, wide = false, full = false }: { photos: EduJournal['images']; wide?: boolean; full?: boolean }) {
  return (
    <div className={wide ? 'jfig ph' : 'jfig'}>
      {photos.map((photo) => (
        <figure key={photo.fileId} className={full ? 'w' : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element -- 로그인한 사람만 받는 저장소 사진 */}
          <img src={photoUrl(photo.fileId)} alt={photo.caption || '교육 사진'} />
          {photo.caption && <figcaption>{photo.caption}</figcaption>}
        </figure>
      ))}
    </div>
  )
}

const PHOTO_TOKEN = /\{\{사진(\d+)\}\}/g

/** 교육 내용. {{사진N}} 자리에 N번 사진을 가로 전체로 넣는다 (없는 번호는 지운다). */
function Body({ text, images }: { text: string; images: EduJournal['images'] }) {
  const parts = text.split(/\{\{사진(\d+)\}\}/)
  return (
    <>
      {parts.map((part, index) => {
        if (index % 2 === 0) return part ? <div key={index} className="jtxt">{part}</div> : null
        const image = images[Number(part) - 1]
        return image ? <Figures key={index} photos={[image]} full /> : null
      })}
    </>
  )
}

/** 일지의 출력 양식대로 A4 장들을 그린다 */
export function JournalSheets({ journal }: { journal: EduJournal }) {
  if (journal.form === 'rec') return <RecSheets journal={journal} />
  if (journal.form === 'sh') return <ShSheets journal={journal} />
  return <EdSheets journal={journal} />
}

function EdSheets({ journal }: { journal: EduJournal }) {
  const kinds = kindsOf(journal)
  const etc = kindEtcOf(journal)
  const count = journal.cnt ?? {}
  const done = count.dT || journal.attend || ''
  const notReason = count.nR || journal.reason || ''
  const people = journal.participants.split(/[,\n]/).map((name) => name.trim()).filter(Boolean)
  const special = journal.special || (people.length ? `교육 참가자 : ${people.join(', ')}` : '')
  const conductors = conductorsOf(journal)
  const pages = journal.pages.length ? journal.pages : ['']
  const placed = new Set([...pages.join('\n').matchAll(PHOTO_TOKEN)].map((match) => Number(match[1]) - 1))
  const mats = journal.mats ?? {}
  const mark = (key: 'g' | 'p' | 'v' | 'e') => (mats[key] ? '○' : '')

  return (
    <>
      {pages.map((text, index) => {
        const last = index === pages.length - 1
        // 본문 어디든 {{사진N}} 으로 넣은 사진은 그 자리에만 나오고, 아래 사진 모음에서는 뺀다
        const photos = journal.images.filter((image, imageIndex) => !placed.has(imageIndex) && (image.page === index || (last && image.page >= pages.length)))
        const inline = photos.length <= 4 ? photos : []
        return [
          <div key={`p${index}`} className="pj ed">
            <div className="edtop">
              <div className="edttl">{sheetTitle(journal)}</div>
              <table className="edsg">
                <colgroup><col style={{ width: '10%' }} /><col /><col /><col /><col /></colgroup>
                <tbody>
                  <tr><th rowSpan={2}>결<br />재</th>{SIGNS.map((sign) => <th key={sign}>{sign}</th>)}</tr>
                  <tr>{SIGNS.map((sign) => <td key={sign} style={{ height: 46 }} />)}</tr>
                </tbody>
              </table>
            </div>
            <div className="edsub">
              교육제목 : <span className="v">{journal.subject || journal.type}</span>
              {pages.length > 1 && <span className="pg">({index + 1}/{pages.length})</span>}
            </div>
            <table>
              <colgroup><col style={{ width: '10.5%' }} /><col /></colgroup>
              <tbody>
                <tr><th>교육일시</th><td>{dateLine(journal)}</td></tr>
                <tr>
                  <th>교육의<br />구 분</th>
                  <td className="edk">
                    <div><Check on={kinds.includes(1)} />{KIND_LABELS[0]} <Check on={kinds.includes(2)} />{KIND_LABELS[1]}</div>
                    <div><Check on={kinds.includes(3)} />{KIND_LABELS[2]} <Check on={kinds.includes(4)} />{KIND_LABELS[3]}</div>
                    <div><Check on={kinds.includes(5)} />{KIND_LABELS[4]}</div>
                    <div><Check on={kinds.includes(6)} />기타( {etc || <span className="sp" />} )교육</div>
                  </td>
                </tr>
                <tr>
                  <th>교 육<br />인 원</th>
                  <td className="np">
                    <table className="inner">
                      <colgroup><col style={{ width: '16%' }} /><col style={{ width: '16.5%' }} /><col style={{ width: '16.5%' }} /><col style={{ width: '16.5%' }} /><col /></colgroup>
                      <tbody>
                        <tr><th>구 분</th><th>계</th><th>남</th><th>여</th><th>비 고</th></tr>
                        <tr><td>교육대상자수</td><td>{count.tT}</td><td>{count.tM}</td><td>{count.tF}</td><td>{count.tR}</td></tr>
                        <tr><td>교육실시자수</td><td>{done}</td><td>{count.dM}</td><td>{count.dF}</td><td>{count.dR}</td></tr>
                        <tr><td>교육미실시자수</td><td>{count.nT}</td><td>{count.nM}</td><td>{count.nF}</td><td>{notReason}</td></tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr><th style={{ height: 40 }}>교육목표</th><td className="l pre">{journal.goal}</td></tr>
                <tr>
                  <th>교육자료</th>
                  <td className="np">
                    <table className="inner">
                      <tbody><tr><td>교안</td><td>{mark('g')}</td><td>프로젝터</td><td>{mark('p')}</td><td>VTR</td><td>{mark('v')}</td><td>기타</td><td>{mats.eTxt || mark('e')}</td></tr></tbody>
                    </table>
                  </td>
                </tr>
                <tr>
                  <th>교 육</th>
                  <td className="jc l">
                    <Body text={text} images={journal.images} />
                    {inline.length > 0 && <Figures photos={inline} />}
                  </td>
                </tr>
                <tr>
                  <th>교육실시자</th>
                  <td className="np">
                    <table className="inner">
                      <colgroup><col style={{ width: '21%' }} /><col style={{ width: '21%' }} /><col /></colgroup>
                      <tbody>
                        <tr><th>직 명</th><th>성 명</th><th>교육실시 장소</th></tr>
                        {conductors.map((row, rowIndex) => <tr key={rowIndex}><td>{row.title}</td><td>{row.name}</td><td>{row.place}</td></tr>)}
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr><th style={{ height: '38mm' }}>특기사항</th><td className="l pre">{special}</td></tr>
              </tbody>
            </table>
            <div className="jf"><span>{journal.no ? `No. ${journal.no}` : ''}</span><span>{COMPANY}</span><span>A4 (210×297mm)</span></div>
          </div>,
          photos.length > 4 && (
            <div key={`f${index}`} className="pj">
              <table>
                <tbody>
                  <tr><th className="phh">교육 사진 — {journal.subject || journal.type} ({journal.date})</th></tr>
                  <tr><td className="phb"><Figures photos={photos} wide /></td></tr>
                </tbody>
              </table>
            </div>
          ),
        ]
      })}
    </>
  )
}

/** 쪽마다 붙는 사진 ({{사진N}} 으로 본문에 넣은 것 빼고). 마지막 쪽은 쪽 번호가 넘친 사진도 받는다. */
function pagePhotos(journal: EduJournal, pages: string[], index: number) {
  const placed = new Set([...pages.join('\n').matchAll(PHOTO_TOKEN)].map((match) => Number(match[1]) - 1))
  const last = index === pages.length - 1
  return journal.images.filter((image, imageIndex) => !placed.has(imageIndex) && (image.page === index || (last && image.page >= pages.length)))
}

/** 사진이 4장을 넘으면 사진만 모은 장 */
function PhotoSheet({ journal, photos, label }: { journal: EduJournal; photos: EduJournal['images']; label: string }) {
  return (
    <div className="pj">
      <table>
        <tbody>
          <tr><th className="phh">{label} — {journal.subject || journal.type} ({journal.date})</th></tr>
          <tr><td className="phb"><Figures photos={photos} wide /></td></tr>
        </tbody>
      </table>
    </div>
  )
}

const REC_SIGNS = ['실시부서장', '사 장']
/** 교육훈련기록부의 교육일시 (원본 jDateText) */
function recDate(journal: EduJournal) {
  if (!journal.date) return ''
  const [y, m, d] = journal.date.split('-').map(Number)
  let text = `${y}년 ${m}월 ${d}일`
  if (journal.dateEnd && journal.dateEnd !== journal.date) text += ` ~ ${Number(journal.dateEnd.split('-')[2])}일`
  if (journal.time) text += ` ${journal.time}`
  if (journal.hours) text += `  ( ${formatHours(journal.hours)}시간 )`
  return text
}

/** 교육훈련기록부 (구양식). 원본 jForm 의 rec 양식 */
function RecSheets({ journal }: { journal: EduJournal }) {
  const pages = journal.pages.length ? journal.pages : ['']
  const people = journal.participants.split(/[,\n]/).map((name) => name.trim()).filter(Boolean)
  return (
    <>
      {pages.map((text, index) => {
        const photos = pagePhotos(journal, pages, index)
        return [
          <div key={`p${index}`} className="pj st">
            <table>
              <colgroup><col /><col style={{ width: '16%' }} /><col style={{ width: '6%' }} /><col style={{ width: '16%' }} /></colgroup>
              <tbody>
                <tr>
                  <td rowSpan={2} className="l" style={{ verticalAlign: 'bottom', padding: '4px 8px' }}>
                    <div className="jt">교 육 훈 련 기 록 부</div>
                    <div className="jst">TRAINING PERFORMANCE REPORT</div>
                    <div style={{ fontSize: 11, marginTop: 8 }}>No. {journal.no}</div>
                  </td>
                  <th>{REC_SIGNS[0]}</th><th rowSpan={2}>결<br /><br />재</th><th>{REC_SIGNS[1]}</th>
                </tr>
                <tr><td style={{ height: 52 }} /><td /></tr>
              </tbody>
            </table>
            <table>
              <colgroup><col style={{ width: '15%' }} /><col style={{ width: '35%' }} /><col style={{ width: '6%' }} /><col style={{ width: '12%' }} /><col style={{ width: '16%' }} /><col style={{ width: '16%' }} /></colgroup>
              <tbody>
                <tr><th rowSpan={2}>교육과목<br />SUBJECT</th><td>{journal.type}</td><th rowSpan={2}>강<br />사</th><td>사 내</td><td colSpan={2}>{journal.instType === '사내' ? journal.inst : ''}</td></tr>
                <tr><td>{journal.subject}</td><td>사 외</td><td colSpan={2}>{journal.instType === '사외' ? journal.inst : ''}</td></tr>
                <tr><th>교육일시</th><td colSpan={3}>{recDate(journal)}</td><th>참석인원</th><td style={{ textAlign: 'right', paddingRight: 8 }}>{journal.attend || people.length || ''} 명</td></tr>
                <tr><th>교육대상</th><td>{journal.target}</td><th rowSpan={2}>준<br />비<br />물</th><td colSpan={3} rowSpan={2}>{journal.prep}</td></tr>
                <tr><th>교육장소</th><td>{journal.place}</td></tr>
              </tbody>
            </table>
            <table>
              <tbody>
                <tr>
                  <td className="l" style={{ height: '138mm', verticalAlign: 'top' }}>
                    <u><i>주요교육내용</i></u>
                    {pages.length > 1 && <span style={{ float: 'right', fontSize: 10 }}>({index + 1}/{pages.length})</span>}
                    <Body text={text} images={journal.images} />
                    {photos.length > 0 && photos.length <= 4 && <Figures photos={photos} />}
                  </td>
                </tr>
              </tbody>
            </table>
            <table>
              <tbody>
                <tr>
                  <td className="l" style={{ height: '28mm', verticalAlign: 'top' }}>
                    <u><i>교육 참가자 명</i></u>
                    <div className="jparts">{people.map((name, nameIndex) => <span key={nameIndex}>{name}</span>)}</div>
                  </td>
                </tr>
              </tbody>
            </table>
            <table>
              <tbody>
                <tr><th style={{ width: '50%' }}>교육 결과 평가 (필요한 경우)</th><th>건 의 사 항</th></tr>
                <tr><td className="l pre" style={{ height: '20mm' }}>{journal.evalTxt}</td><td className="l pre">{journal.suggest}</td></tr>
              </tbody>
            </table>
            <div className="jf"><span /><span>{COMPANY}</span><span>A4(210×297mm)</span></div>
          </div>,
          photos.length > 4 && <PhotoSheet key={`f${index}`} journal={journal} photos={photos} label="교육·훈련 사진" />,
        ]
      })}
    </>
  )
}

const SH_SIGNS = ['담 당', '실시부서장', '대표이사']
export const SH_KINDS = [
  '신규 채용시 교육(8시간 이상)',
  '작업내용 변경시 교육(2시간 이상)',
  '특별안전보건 교육(16시간 이상)',
  '일반 안전보건 교육(분기 6시간 이상)',
  '관리감독자 교육(년 16시간 이상)',
  '기타(　　　) 교육',
]

/** 안전보건 교육일지 (구양식). 원본 shForm */
function ShSheets({ journal }: { journal: EduJournal }) {
  const pages = journal.pages.length ? journal.pages : ['']
  const [y, m, d] = (journal.date || '--').split('-')
  const count = journal.cnt ?? {}
  const conductors = journal.conductors ?? []
  return (
    <>
      {pages.map((text, index) => {
        const photos = pagePhotos(journal, pages, index)
        return [
          <div key={`p${index}`} className="pj st">
            <table>
              <colgroup><col /><col style={{ width: '5%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /></colgroup>
              <tbody>
                <tr>
                  <td rowSpan={2} className="l" style={{ padding: 0, verticalAlign: 'bottom' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '4px 8px 0' }}>
                      <span style={{ fontSize: 11 }}>No. {journal.no}</span>
                      <span className="jt" style={{ fontSize: 20, letterSpacing: 3 }}>안전보건 교육일지</span>
                      <span style={{ width: 70 }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #000', marginTop: 10, padding: '4px 8px', fontSize: 11 }}>
                      <span>작성일자 : {y} . {m} . {d} .</span><span>작성자 : {journal.writer}</span><span />
                    </div>
                  </td>
                  <th rowSpan={2}>결<br /><br />재</th>
                  {SH_SIGNS.map((sign) => <th key={sign}>{sign}</th>)}
                </tr>
                <tr>{SH_SIGNS.map((sign) => <td key={sign} style={{ height: 46 }} />)}</tr>
              </tbody>
            </table>
            <table>
              <colgroup><col style={{ width: '14%' }} /><col /></colgroup>
              <tbody>
                <tr>
                  <th>교육의<br />구 분</th>
                  <td className="np">
                    <div className="kinds">
                      {SH_KINDS.map((label, kindIndex) => (
                        <span key={label} className={Number(journal.kind) === kindIndex + 1 ? 'kon' : undefined}>
                          <b>{kindIndex + 1}</b>. {kindIndex === 5 && journal.kindEtc ? `기타( ${journal.kindEtc} ) 교육` : label}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
                <tr>
                  <th>교육인원</th>
                  <td className="np">
                    <table className="inner">
                      <tbody>
                        <tr><th style={{ width: '24%' }}>구 분</th><th style={{ width: '11%' }}>계</th><th style={{ width: '11%' }}>남</th><th style={{ width: '11%' }}>여</th><th>교육 미실시 사유</th></tr>
                        <tr><td>교육 대상자수</td><td>{count.tT}</td><td>{count.tM}</td><td>{count.tF}</td><td rowSpan={3} className="l pre">{journal.reason}</td></tr>
                        <tr><td>교육 실시자수</td><td>{count.dT}</td><td>{count.dM}</td><td>{count.dF}</td></tr>
                        <tr><td>교육 미 실시자수</td><td>{count.nT}</td><td>{count.nM}</td><td>{count.nF}</td></tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr><th>교육과목</th><td className="l">{journal.subject}</td></tr>
                <tr>
                  <th>교육내용{pages.length > 1 && <><br /><span style={{ fontSize: 10 }}>({index + 1}/{pages.length})</span></>}</th>
                  <td className="l" style={{ height: '112mm', verticalAlign: 'top' }}>
                    <Body text={text} images={journal.images} />
                    {photos.length > 0 && photos.length <= 4 && <Figures photos={photos} />}
                  </td>
                </tr>
                <tr>
                  <th>교육실시자<br />및 장소</th>
                  <td className="np">
                    <table className="inner">
                      <tbody>
                        <tr><th>성 명</th><th>직 명</th><th style={{ width: '30%' }}>교육 일자</th><th style={{ width: '28%' }}>교육 장소</th></tr>
                        {[0, 1, 2, 3].map((rowIndex) => {
                          const row = conductors[rowIndex] ?? {}
                          return <tr key={rowIndex}><td>{row.name}</td><td>{row.title}</td><td>{row.date}</td><td>{row.place}</td></tr>
                        })}
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr><th style={{ height: '22mm' }}>특기사항</th><td className="l pre">{journal.special}</td></tr>
              </tbody>
            </table>
            <div className="jf"><span /><span>{COMPANY}</span><span>A4 (210×297mm)</span></div>
          </div>,
          photos.length > 4 && <PhotoSheet key={`f${index}`} journal={journal} photos={photos} label="교육 사진" />,
        ]
      })}
    </>
  )
}

/** 양식 모양. 화면(.edu-sheets 안)과 인쇄 창에 같이 쓴다. */
export const SHEET_CSS = `
.edu-sheets .pj{width:190mm;max-width:100%;margin:0 auto 14px;padding:8mm 6mm;background:#fff;color:#000;box-shadow:0 1px 4px rgba(0,0,0,.2);font-family:"Malgun Gothic","Noto Sans KR",sans-serif;box-sizing:border-box}
.edu-sheets .pj table{width:100%;table-layout:fixed;border-collapse:collapse}
.edu-sheets .pj th,.edu-sheets .pj td{border:1px solid #000;font-size:11px;padding:3px 5px;height:26px;font-weight:400;text-align:center;vertical-align:middle}
.edu-sheets .pj td.l{text-align:left}
.edu-sheets .pj td.np{padding:0}
.edu-sheets .pj td.pre{white-space:pre-wrap;vertical-align:top}
.edu-sheets .edtop{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.edu-sheets .edttl{flex:1;text-align:center;font-size:23px;font-weight:700;color:#1a33d6;letter-spacing:1px;padding-top:26px}
.edu-sheets table.edsg{width:47%;flex:none}
.edu-sheets table.edsg th,.edu-sheets table.edsg td{padding:2px}
.edu-sheets .edsub{font-size:11.5px;font-weight:700;margin:10px 0 5px}
.edu-sheets .edsub .v{color:#1a33d6}
.edu-sheets .edsub .pg{float:right;font-weight:400}
.edu-sheets .edk{text-align:left!important;font-size:10.5px!important;line-height:2.1;padding:3px 6px!important}
.edu-sheets .ck{display:inline-block;width:11px;height:11px;border:1px solid #000;margin:0 4px 0 0;vertical-align:-1px;text-align:center;line-height:10px;font-size:10px;font-weight:700}
.edu-sheets .sp{display:inline-block;width:20px}
.edu-sheets table.inner th,.edu-sheets table.inner td{border-top:0;border-left:0;height:24px}
.edu-sheets table.inner tr>*:last-child{border-right:0}
.edu-sheets table.inner tr:last-child>*{border-bottom:0}
.edu-sheets .jc{height:86mm;vertical-align:top!important}
.edu-sheets .jtxt{white-space:pre-wrap;text-align:left;font-size:11.5px;line-height:1.55;overflow-wrap:anywhere}
.edu-sheets .jfig{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;justify-content:center}
.edu-sheets .jfig figure{margin:0;width:31%;text-align:center}
.edu-sheets .jfig img{width:100%;max-height:52mm;object-fit:contain}
.edu-sheets .jfig figure.w{width:100%}
.edu-sheets .jfig figure.w img{max-height:70mm}
.edu-sheets .jfig.ph figure{width:48%}
.edu-sheets .jfig.ph img{max-height:75mm}
.edu-sheets figcaption{font-size:10.5px;font-weight:700}
.edu-sheets .phh{font-size:14px!important;padding:8px!important}
.edu-sheets .phb{height:250mm;vertical-align:top!important}
.edu-sheets .jf{display:flex;justify-content:space-between;font-size:10px;margin-top:6px}
.edu-sheets .pj.st>table+table{margin-top:-1px}
.edu-sheets .jt{font-size:22px;letter-spacing:6px;text-align:center}
.edu-sheets .jst{font-size:11px;text-align:center;color:#333;margin-top:4px}
.edu-sheets .jparts{display:grid;grid-template-columns:repeat(6,1fr);gap:4px 8px;margin-top:6px;font-size:11px}
.edu-sheets .kinds{display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;text-align:left;font-size:11px;padding:5px 8px}
.edu-sheets .kinds .kon{font-weight:700}
.edu-sheets .kinds .kon b{border:1.5px solid #000;border-radius:50%;padding:0 4px}
@media print{
  @page{size:A4 portrait;margin:8mm}
  body{margin:0}
  .edu-sheets .pj{box-shadow:none;margin:0;padding:0;width:auto;break-after:page}
  .edu-sheets .pj:last-child{break-after:auto}
}
`
