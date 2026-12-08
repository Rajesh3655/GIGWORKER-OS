import type { ReactNode } from 'react'
import {
  ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'

export const c = {
  bg: '#f6f5ed', card: '#fffefa', ink: '#192720', muted: '#59685d', line: '#dee3d7',
  forest: '#143e2e', green: '#216247', lime: '#d8efad', soft: '#e8efdf', warning: '#8c551c',
  warningBg: '#f9edd7', danger: '#a23e36', dangerBg: '#f9e9e6', white: '#ffffff',
}
export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  fill: { flex: 1 },
  title: { color: c.ink, fontSize: 36, fontWeight: '800', letterSpacing: -1.5 },
  section: { color: c.ink, fontSize: 20, fontWeight: '700', letterSpacing: -0.45 },
  body: { color: c.ink, fontSize: 15, lineHeight: 22 },
  muted: { color: c.muted, fontSize: 13, lineHeight: 19 },
  small: { color: c.muted, fontSize: 12, fontWeight: '600' },
  label: { color: c.ink, fontSize: 13, fontWeight: '700' },
  amount: { color: c.ink, fontSize: 23, fontWeight: '800', letterSpacing: -0.65, fontVariant: ['tabular-nums'] },
  divider: { borderTopWidth: 1, borderColor: c.line },
})

export function Page({ children, maxWidth = 1040 }: { children: ReactNode; maxWidth?: number }) {
  const safe = useSafeAreaInsets()
  return <ScrollView style={{ backgroundColor: c.bg }} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{ alignItems: 'center', flexGrow: 1, paddingTop: 22 + safe.top, paddingBottom: 28 }}>
    <View style={{ width: '100%', maxWidth, paddingHorizontal: 20, gap: 18 }}>{children}</View>
  </ScrollView>
}

export type IconName = keyof typeof Ionicons.glyphMap
export function Icon({ name, size = 20, color = c.green }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} aria-hidden />
}

export function Heading({ title, subtitle, back, action }: { title: string; subtitle?: string; back?: boolean; action?: ReactNode }) {
  return <View style={{ gap: 8 }}>
    {back && <Button label="Back" icon="arrow-back" tone="plain" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />}
    <View style={styles.between}>
      <View style={styles.fill}><Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {!!subtitle && <Text style={styles.muted}>{subtitle}</Text>}</View>
      {action}
    </View>
  </View>
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line,
    borderRadius: 18, padding: 16, gap: 12 }, style]}>{children}</View>
}

export function Button({ label, icon, tone = 'primary', disabled, onPress }: {
  label: string; icon?: IconName; tone?: 'primary' | 'secondary' | 'plain' | 'danger'; disabled?: boolean; onPress: () => void;
}) {
  const color = tone === 'primary' ? c.white : tone === 'danger' ? c.danger : c.forest
  const backgroundColor = tone === 'primary' ? c.forest : tone === 'secondary' ? c.soft : tone === 'danger' ? c.dangerBg : 'transparent'
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 44, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'row', gap: 6, paddingHorizontal: 13, borderRadius: 11, backgroundColor,
      opacity: disabled ? 0.5 : pressed ? 0.75 : 1 })}>
    {!!icon && <Icon name={icon} size={17} color={color} />}
    <Text style={{ color, fontSize: 14, fontWeight: '700' }}>{label}</Text>
  </Pressable>
}

export function Chips<T extends string>({ options, value, onChange }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void;
}) {
  return <View style={styles.wrap}>{options.map(([id, label]) => <Pressable key={id}
    accessibilityRole="button" accessibilityState={{ selected: id === value }} onPress={() => onChange(id)}
    style={{ paddingHorizontal: 13, paddingVertical: 8, minHeight: 36, justifyContent: 'center',
      borderRadius: 18, borderWidth: 1, borderColor: id === value ? c.forest : c.line,
      backgroundColor: id === value ? c.forest : c.card }}>
    <Text style={{ color: id === value ? c.white : c.muted, fontSize: 13, fontWeight: '600' }}>{label}</Text>
  </Pressable>)}</View>
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return <View style={{ gap: 5 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={c.muted}
      style={[{ borderWidth: 1, borderColor: error ? c.danger : c.line, borderRadius: 10, paddingHorizontal: 12,
        paddingVertical: 10, minHeight: 44, backgroundColor: c.card, color: c.ink, fontSize: 15 }, props.style]} />
    {!!error && <Text accessibilityLiveRegion="polite" style={{ color: c.danger, fontSize: 13 }}>{error}</Text>}
  </View>
}

export function Notice({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return <View style={{ borderRadius: 10, backgroundColor: warning ? c.warningBg : c.soft, padding: 12 }}>
    <Text accessibilityLiveRegion="polite" style={{ color: warning ? c.warning : c.forest, lineHeight: 19, fontSize: 13 }}>{children}</Text>
  </View>
}

export function Empty({ title, details, icon = 'wallet-outline' }: { title: string; details: string; icon?: IconName }) {
  return <Card style={{ alignItems: 'center', paddingVertical: 27 }}>
    <View style={{ backgroundColor: c.soft, borderRadius: 16, padding: 10 }}><Icon name={icon} size={24} /></View>
    <Text style={styles.section}>{title}</Text><Text style={[styles.muted, { textAlign: 'center' }]}>{details}</Text>
  </Card>
}

export function Loading() {
  return <View style={{ flex: 1, minHeight: 110, justifyContent: 'center', backgroundColor: c.bg }}>
    <ActivityIndicator color={c.green} accessibilityLabel="Loading" />
  </View>
}

export function confirmAction(title: string, details: string, action: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${details}`)) action()
  } else {
    Alert.alert(title, details, [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', style: 'destructive', onPress: action }])
  }
}
