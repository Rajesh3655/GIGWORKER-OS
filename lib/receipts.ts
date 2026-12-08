import { File } from 'expo-file-system'
import type { ImagePickerAsset } from 'expo-image-picker'
import { result } from './ledger'
import { db } from './supabase'

const types = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const
const maxSize = 5 * 1024 * 1024

export function receiptType(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg'
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return 'png'
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'webp'
  return null
}

export async function uploadReceipt(userId: string, asset: ImagePickerAsset) {
  const file = asset.file ?? new File(asset.uri)
  if (!file.size || file.size > maxSize) throw new Error('Choose a receipt under 5 MB.')
  const buffer = await file.arrayBuffer()
  const kind = receiptType(new Uint8Array(buffer))
  if (!kind) throw new Error('Choose a JPEG, PNG or WebP receipt.')
  const path = `${userId}/${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}.${kind}`
  result(await db().storage.from('receipts').upload(path, buffer, { contentType: types[kind] }))
  return path
}

export async function removeReceipt(path: string) {
  result(await db().storage.from('receipts').remove([path]))
}
