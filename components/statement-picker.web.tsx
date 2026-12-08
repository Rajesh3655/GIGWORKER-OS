import type { StatementPickerProps } from './statement-picker'
import { c } from './ui'

export function StatementPicker({ disabled, onSelect }: StatementPickerProps) {
  return <label style={{
    display: 'inline-flex', position: 'relative', alignItems: 'center', minHeight: 44,
    backgroundColor: c.forest, color: c.white, borderRadius: 11, padding: '0 13px',
    fontFamily: 'system-ui, sans-serif', fontSize: 14, fontWeight: 700, opacity: disabled ? 0.5 : 1,
  }}>
    Choose CSV
    <input aria-label="Choose CSV" type="file" accept=".csv,text/csv" disabled={disabled}
      style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', cursor: disabled ? 'default' : 'pointer' }}
      onChange={event => {
        const file = event.currentTarget.files?.[0]
        if (file) onSelect(file)
        event.currentTarget.value = ''
      }} />
  </label>
}
