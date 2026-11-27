const blocks = /^(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s?|```)/
const inline = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g

function addInline(element, text) {
  let offset = 0
  for (const match of text.matchAll(inline)) {
    const [token] = match
    element.append(text.slice(offset, match.index))
    const marker = token[0]
    if (marker === '[') {
      const boundary = token.indexOf('](')
      const link = document.createElement('a')
      link.href = token.slice(boundary + 2, -1)
      link.textContent = token.slice(1, boundary)
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      element.append(link)
    } else {
      const bold = token.startsWith('**')
      const width = bold ? 2 : 1
      const formatted = document.createElement(marker === '`' ? 'code' : bold ? 'strong' : 'em')
      formatted.textContent = token.slice(width, -width)
      element.append(formatted)
    }
    offset = match.index + token.length
  }
  element.append(text.slice(offset))
}

export function formatAnswer(text) {
  const fragment = document.createDocumentFragment()
  const lines = text.replaceAll('\r', '').split('\n')
  let index = 0

  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index++
      continue
    }
    if (line.startsWith('```')) {
      const code = document.createElement('code')
      const pre = document.createElement('pre')
      const content = []
      index++
      while (index < lines.length && !lines[index].startsWith('```')) content.push(lines[index++])
      if (index < lines.length) index++
      code.textContent = content.join('\n')
      pre.append(code)
      fragment.append(pre)
      continue
    }
    const heading = line.match(/^(#{1,6})\s+(.*)/)
    if (heading) {
      const element = document.createElement(`h${Math.min(5, heading[1].length + 2)}`)
      addInline(element, heading[2])
      fragment.append(element)
    } else if (line.startsWith('>')) {
      const quote = document.createElement('blockquote')
      addInline(quote, line.slice(1).trim())
      fragment.append(quote)
    } else if (/^([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\d/.test(line)
      const pattern = ordered ? /^\d+[.)]\s+/ : /^[-*+]\s+/
      const list = document.createElement(ordered ? 'ol' : 'ul')
      if (ordered) list.start = Number.parseInt(line, 10)
      while (index < lines.length && pattern.test(lines[index])) {
        const item = document.createElement('li')
        addInline(item, lines[index++].replace(pattern, ''))
        list.append(item)
      }
      fragment.append(list)
      continue
    } else {
      const paragraph = document.createElement('p')
      const content = [line.trim()]
      while (index + 1 < lines.length && lines[index + 1].trim() && !blocks.test(lines[index + 1])) {
        content.push(lines[++index].trim())
      }
      addInline(paragraph, content.join(' '))
      fragment.append(paragraph)
    }
    index++
  }
  return fragment
}
