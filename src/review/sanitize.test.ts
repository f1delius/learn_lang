import { describe, expect, it } from 'vitest'
import { sanitizeHtml } from './sanitize'

describe('sanitizeHtml', () => {
  it('keeps allowlisted formatting tags', () => {
    expect(sanitizeHtml('a <b>bold</b> and <i>italic</i>')).toBe(
      'a <b>bold</b> and <i>italic</i>',
    )
    expect(sanitizeHtml('line<br>break')).toBe('line<br>break')
    expect(sanitizeHtml('<ruby>漢<rt>かん</rt></ruby>')).toBe(
      '<ruby>漢<rt>かん</rt></ruby>',
    )
  })

  it('unwraps disallowed tags but keeps their text', () => {
    expect(sanitizeHtml('<a href="http://x">link</a>')).toBe('link')
    expect(sanitizeHtml('<h1>Title</h1>')).toBe('Title')
  })

  it('drops scripts entirely and strips attributes', () => {
    expect(sanitizeHtml('<span onclick="steal()" style="x">hi</span>')).toBe(
      '<span>hi</span>',
    )
    expect(sanitizeHtml('safe<script>evil()</script>')).toBe('safe')
  })

  it('keeps <img> with only its src and alt', () => {
    expect(sanitizeHtml('<img src="cat.png" onerror="evil()">')).toBe(
      '<img src="cat.png" alt="">',
    )
    expect(sanitizeHtml('<img src="a b.png" alt="a cat">')).toBe(
      '<img src="a b.png" alt="a cat">',
    )
    expect(sanitizeHtml('<img alt="no source">')).toBe('')
    expect(sanitizeHtml('<img src="x&quot; onerror=y.png">')).toContain('&quot;')
  })

  it('drops Anki [sound:…] markup', () => {
    expect(sanitizeHtml('yo[sound:yo.mp3]')).toBe('yo')
    expect(sanitizeHtml('<b>よ</b> [sound:rec 01.ogg]')).toBe('<b>よ</b> ')
  })

  it('escapes bare text so it cannot inject markup', () => {
    expect(sanitizeHtml('1 < 2 && 3 > 2')).toBe('1 &lt; 2 &amp;&amp; 3 &gt; 2')
  })
})
