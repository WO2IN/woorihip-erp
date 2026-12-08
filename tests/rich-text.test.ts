import { describe, expect, it } from 'vitest'
import { richTextIsEmpty, richTextPlain, sanitizeRichText } from '@/lib/rich-text'

describe('HTML 정화 (sanitizeRichText)', () => {
  it('스크립트·iframe 은 내용까지 지운다', () => {
    expect(sanitizeRichText('<p>a<script>alert(1)</script>b</p>')).toBe('<p>ab</p>')
    expect(sanitizeRichText('<iframe src="x"></iframe>ok')).toBe('ok')
    expect(sanitizeRichText('<svg onload="alert(1)"><circle/></svg>ok')).toBe('ok')
  })

  it('이벤트 속성과 javascript: 링크를 지운다', () => {
    expect(sanitizeRichText('<b onclick="alert(1)">x</b>')).toBe('<b>x</b>')
    expect(sanitizeRichText('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>')
    expect(sanitizeRichText('<a href="https://example.com">x</a>')).toBe('<a href="https://example.com">x</a>')
  })

  it('이미지는 data:image 만, 아니면 통째로 뺀다', () => {
    expect(sanitizeRichText('<img src="https://evil/x.png" onerror="alert(1)">')).toBe('')
    expect(sanitizeRichText('<img src="data:image/png;base64,AAAA">')).toBe('<img src="data:image/png;base64,AAAA" alt="">')
  })

  it('허용한 스타일만 남긴다', () => {
    expect(sanitizeRichText('<span style="color: #f00; background: url(x); position: fixed">x</span>')).toBe('<span style="color: #f00">x</span>')
    expect(sanitizeRichText('<span style="color: expression(alert(1))">x</span>')).toBe('<span>x</span>')
  })

  it('목록에 없는 태그는 태그만 지우고 글은 남긴다', () => {
    expect(sanitizeRichText('<h1>제목</h1>')).toBe('제목')
  })
})

describe('글만 뽑기', () => {
  it('줄바꿈과 엔티티를 살린다', () => {
    expect(richTextPlain('<p>a &amp; b</p><p>c<br>d</p>')).toBe('a & b\nc\nd')
    expect(richTextIsEmpty('<p><br></p>')).toBe(true)
  })
})
