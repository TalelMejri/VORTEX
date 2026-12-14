type Cell = string | number | null | undefined

const escape = (value: Cell) => {
  let s = value == null ? '' : String(value)
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const toCsv = (header: string[], rows: Cell[][]) => [header, ...rows].map((r) => r.map(escape).join(',')).join('\r\n')

export const downloadCsv = (filename: string, csv: string) => {
  // The byte-order mark lets spreadsheet tools read accents and Arabic correctly.
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
