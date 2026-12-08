import { File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'

export async function shareText(filename: string, text: string, mimeType: string) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is unavailable')
  const file = new File(Paths.cache, filename)
  file.create({ overwrite: true })
  try { file.write(text); await Sharing.shareAsync(file.uri, { mimeType }) }
  finally { file.delete() }
}

export async function sharePDF(html: string) {
  if (Platform.OS === 'web') {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
    frame.onload = () => {
      const target = frame.contentWindow
      target?.addEventListener('afterprint', () => frame.remove(), { once: true })
      target?.print()
    }
    frame.srcdoc = html
    document.body.appendChild(frame)
    return
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is unavailable')
  const output = await Print.printToFileAsync({ html })
  const file = new File(output.uri)
  try { await Sharing.shareAsync(output.uri, { mimeType: 'application/pdf', UTI: '.pdf' }) }
  finally { file.delete() }
}
