import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { Button } from './ui'

export type StatementFile = { name: string; size: number; text: () => Promise<string> }
export type StatementPickerProps = { disabled: boolean; onSelect: (file: StatementFile) => void; onError: () => void }

export function StatementPicker({ disabled, onSelect, onError }: StatementPickerProps) {
  async function choose() {
    try {
      const selected = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain', 'application/vnd.ms-excel'], copyToCacheDirectory: true })
      if (selected.canceled) return
      const asset = selected.assets[0]
      const file = new File(asset.uri)
      onSelect({ name: asset.name, size: file.size, text: () => file.text() })
    } catch { onError() }
  }
  return <Button label="Choose CSV" icon="document-outline" disabled={disabled} onPress={() => { void choose() }} />
}
