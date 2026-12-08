import { useState } from 'react'
import { Text, View } from 'react-native'
import { StatementPicker, type StatementFile } from '@/components/statement-picker'
import { Button, Card, Chips, Field, Notice, c, styles } from '@/components/ui'
import { providers } from '@/lib/catalog'
import { type Account, type GigPlatform, errorMessage, platformName, result, saveRow, useSave } from '@/lib/ledger'
import { db } from '@/lib/supabase'
import { importConnector, parseStatement, statementHeaders } from '@/lib/imports'
import { shareText } from '@/lib/share'

export function Platforms({ data }: { data: Account }) {
  const [editing, setEditing] = useState<GigPlatform | null>(null)
  const [provider, setProvider] = useState('other')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const save = useSave(async (changes: { name: string; provider: string }) => result(await saveRow('platforms', changes, editing?.id)))
  const toggle = useSave(async (row: GigPlatform) =>
    result(await saveRow('platforms', { enabled: !row.enabled, is_primary: row.enabled ? false : row.is_primary }, row.id)))
  const primary = useSave(async (id: string) => result(await db().rpc('set_primary', { p_platform: id })))
  const error = save.error ?? toggle.error ?? primary.error
  const busy = save.isPending || toggle.isPending || primary.isPending
  function reset() { setEditing(null); setName(''); setProvider('other'); setMessage('') }
  async function submit() {
    setMessage('')
    if (!name.trim()) { setMessage('Enter a platform name.'); return }
    try { await save.mutateAsync({ name: name.trim(), provider }); reset() }
    catch { /* The mutation error appears below the form. */ }
  }
  return <>
    <Notice>Record earnings manually or import statements using a CSV file.</Notice>
    {data.platforms.map(row => <Card key={row.id}>
      <View style={styles.between}>
        <Text style={styles.section}>{row.name}</Text>
        <Text style={[styles.small, { color: row.enabled ? c.green : c.muted }]}>{row.is_primary ? 'Primary' : row.enabled ? 'Active' : 'Disabled'}</Text>
      </View>
      <Text style={styles.muted}>Connection status · {importConnector.status}</Text>
      <View style={styles.wrap}>
        <Button label="Edit" tone="secondary" disabled={busy} onPress={() => { setEditing(row); setName(row.name); setProvider(row.provider) }} />
        <Button label={row.enabled ? 'Disable' : 'Enable'} tone="plain" disabled={busy} onPress={() => toggle.mutate(row)} />
        {row.enabled && !row.is_primary && <Button label="Make primary" tone="plain" disabled={busy} onPress={() => primary.mutate(row.id)} />}
      </View>
    </Card>)}
    <Card>
      <Text style={styles.section}>{editing ? `Edit ${editing.name}` : 'Add platform'}</Text>
      <Chips value={provider} options={providers} onChange={value => { setProvider(value); setName(value === 'other' ? '' : providers.find(row => row[0] === value)?.[1] ?? '') }} />
      <Field label="Platform name" value={name} onChangeText={setName} maxLength={60} />
      {(message || error) && <Notice warning>{message || errorMessage(error)}</Notice>}
      <View style={styles.wrap}>
        <Button label="Save platform" disabled={busy} onPress={() => { void submit() }} />
        {!!editing && <Button label="Cancel edit" tone="plain" onPress={reset} />}
      </View>
    </Card>
  </>
}

type Pending = { filename: string; platform: string; rows: ReturnType<typeof parseStatement> }
export function Importer({ data }: { data: Account }) {
  const [platform, setPlatform] = useState(data.platforms.find(row => row.is_primary)?.id ?? data.platforms.find(row => row.enabled)?.id ?? '')
  const [pending, setPending] = useState<Pending | null>(null)
  const [message, setMessage] = useState('')
  const [warning, setWarning] = useState(false)
  const [picking, setPicking] = useState(false)
  const run = useSave(async (input: Pending) => {
    const response = result(await db().rpc('import_earnings', { p_platform: input.platform, p_filename: input.filename, p_rows: input.rows })) as { imported: number; duplicates: number }
    setPending(null)
    setMessage(`Imported ${response.imported} rows. Skipped ${response.duplicates} duplicates.`)
    setWarning(false)
  })
  async function choose(file: StatementFile) {
    setPicking(true)
    setMessage('')
    setPending(null)
    try {
      if (!file.name.toLowerCase().endsWith('.csv') || file.size > 512 * 1024) throw new Error('Choose a CSV file under 512 KB.')
      const rows = parseStatement(await file.text(), platform)
      setPending({ filename: file.name.slice(0, 255), platform, rows })
    } catch (error) {
      setWarning(true)
      setMessage(error instanceof Error ? error.message : 'We couldn’t read the statement.')
    } finally { setPicking(false) }
  }
  return <>
    <Card>
      <Text style={styles.section}>Import earnings</Text>
      <Text style={styles.muted}>Choose a platform and upload a statement using the template. Amounts are in rupees and dates use YYYY-MM-DD.</Text>
      <Chips value={platform} onChange={value => { setPlatform(value); setPending(null) }}
        options={data.platforms.filter(row => row.enabled).map(row => [row.id, row.name] as const)} />
      <View style={styles.wrap}>
        <Button label="Download template" tone="secondary" onPress={() => {
          void shareText('gigworker-earnings-template.csv', statementHeaders.join(',') + '\n', 'text/csv').catch(() => {
            setWarning(true); setMessage('We couldn’t download the template.')
          })
        }} />
        <StatementPicker disabled={!platform || picking || run.isPending} onSelect={file => { void choose(file) }}
          onError={() => { setWarning(true); setMessage('We couldn’t open the file picker.') }} />
      </View>
      {pending && <><Text style={styles.body}>{pending.filename} · {pending.rows.length} validated rows</Text>
        <Button label="Import validated rows" disabled={run.isPending} onPress={() => run.mutate(pending)} /></>}
      {run.isError && <Notice warning>Nothing was imported. Check your connection or platform and try again.</Notice>}
      {!!message && <Notice warning={warning}>{message}</Notice>}
    </Card>
    <Card><Text style={styles.section}>{importConnector.history}</Text>
      {data.imports.length ? [...data.imports].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(row => <View key={row.id}
        style={[styles.divider, { paddingTop: 8, gap: 3 }]}>
        <Text style={styles.label}>{row.filename}</Text>
        <Text style={styles.muted}>{platformName(data, row.platform_id)} · {row.imported} imported · {row.duplicates} duplicates · {new Date(row.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</Text>
      </View>) : <Text style={styles.muted}>Imported statements will appear here.</Text>}
    </Card>
  </>
}
