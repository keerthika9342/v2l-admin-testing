import React, { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { esevaiApi } from '../../api/esevai'
import { Modal } from './Modal'
import { Button } from './Button'
import { Select } from './Select'
import { Download, Link2, Link2Off } from 'lucide-react'
import { extractBlobError } from '../../utils/apiError'

type FileKind = 'document' | 'payment' | 'signature' | 'final_document'
type Target = 'image' | 'pdf'
type ImageFormat = 'png' | 'jpg'

interface Props {
  kind: FileKind
  id: number
  fileName: string | null
  sizeBytes: number | null
  fileWidth?: number | null
  fileHeight?: number | null
  /** Icon-only button vs a labelled one */
  variant?: 'icon' | 'button'
  label?: string
}

function formatSize(bytes: number | null | undefined): string {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const isImage = (name: string | null) => !!name && /\.(jpe?g|png|gif|webp|bmp)$/i.test(name)
const isPdf = (name: string | null) => !!name && /\.pdf$/i.test(name)

export const DownloadFileButton: React.FC<Props> = ({
  kind, id, fileName, sizeBytes, fileWidth, fileHeight, variant = 'icon', label = 'Download',
}) => {
  const [open, setOpen] = useState(false)
  const sourceIsPdf = isPdf(fileName)
  const sourceIsImage = isImage(fileName)

  const [target, setTarget] = useState<Target>(sourceIsPdf ? 'pdf' : 'image')
  const [imageFormat, setImageFormat] = useState<ImageFormat>('png')
  const [quality, setQuality] = useState(90)
  const [width, setWidth] = useState<number | ''>(fileWidth ?? '')
  const [height, setHeight] = useState<number | ''>(fileHeight ?? '')
  const [aspectLocked, setAspectLocked] = useState(true)
  const aspectRatio = fileWidth && fileHeight ? fileWidth / fileHeight : null

  const [estimatedSize, setEstimatedSize] = useState<number | null>(sizeBytes)
  const [estimating, setEstimating] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const downloadFormat: 'original' | 'pdf' | 'png' | 'jpg' = target === 'pdf' ? 'pdf' : imageFormat

  const currentOpts = () => ({
    downloadFormat,
    quality,
    width: target === 'image' && width ? Number(width) : undefined,
    height: target === 'image' && height ? Number(height) : undefined,
  })

  // Live size estimate — debounced so we don't hit the server on every keystroke/slider tick.
  useEffect(() => {
    if (!open) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setEstimating(true)
      try {
        const res = await esevaiApi.previewFileSize(kind, id, currentOpts())
        setEstimatedSize(res.data.estimated_size_bytes)
      } catch {
        // Live estimate is a nice-to-have; a failure here shouldn't block downloading.
      } finally {
        setEstimating(false)
      }
    }, 400)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target, imageFormat, quality, width, height])

  const downloadMutation = useMutation({
    mutationFn: () => esevaiApi.downloadFile(kind, id, currentOpts()),
    onSuccess: (res) => {
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      const base = (fileName ?? `${kind}-${id}`).replace(/\.[^.]+$/, '')
      const ext = downloadFormat
      a.href = url
      a.download = `${base}.${ext}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      setOpen(false)
    },
    onError: async (e: any) => toast.error(await extractBlobError(e, 'Error downloading file')),
  })

  const handleWidthChange = (val: string) => {
    const n = val === '' ? '' : Number(val)
    setWidth(n)
    if (aspectLocked && aspectRatio && n !== '') {
      setHeight(Math.round(Number(n) / aspectRatio))
    }
  }
  const handleHeightChange = (val: string) => {
    const n = val === '' ? '' : Number(val)
    setHeight(n)
    if (aspectLocked && aspectRatio && n !== '') {
      setWidth(Math.round(Number(n) * aspectRatio))
    }
  }

  const canConvert = sourceIsImage || sourceIsPdf

  return (
    <>
      {variant === 'icon' ? (
        <button onClick={() => setOpen(true)} title="Download" className="p-1 text-gray-500 hover:text-green-600">
          <Download size={14} />
        </button>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          <Download size={14} /> {label}
        </Button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Download File" size="lg">
        <div className="space-y-4">
          <p className="text-sm font-medium text-gray-800 break-all">{fileName ?? 'file'}</p>

          {canConvert && (
            <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
              {(['image', 'pdf'] as Target[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTarget(t)}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-colors ${
                    target === t ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600'
                  }`}
                >
                  {t === 'image' ? 'Image' : 'PDF'}
                </button>
              ))}
            </div>
          )}

          {target === 'image' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Width (px)</label>
                <input
                  type="number" min={1} value={width}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  placeholder="auto"
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <div className="flex flex-col gap-1 flex-1">
                  <label className="text-sm font-medium text-gray-700">Height (px)</label>
                  <input
                    type="number" min={1} value={height}
                    onChange={(e) => handleHeightChange(e.target.value)}
                    placeholder="auto"
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                {aspectRatio && (
                  <button
                    type="button"
                    title={aspectLocked ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                    onClick={() => setAspectLocked((v) => !v)}
                    className="p-2 text-gray-500 hover:text-blue-600 mb-0.5"
                  >
                    {aspectLocked ? <Link2 size={16} /> : <Link2Off size={16} />}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-gray-700">Quality: {quality}%</label>
          </div>
          <input
            type="range" min={10} max={100} step={5} value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full accent-blue-600"
          />

          {target === 'image' && (
            <Select
              label="File type"
              value={imageFormat}
              onChange={(e) => setImageFormat(e.target.value as ImageFormat)} 
              options={[
                { value: 'png', label: 'PNG' },
                { value: 'jpg', label: 'JPG' },
              ]}
            />
          )}
          <div className="border-t pt-3 space-y-1 text-sm">
            <div className="flex justify-between text-gray-500">
              <span>Current</span>
              <span>{formatSize(sizeBytes)}{fileWidth && fileHeight ? ` · ${fileWidth}×${fileHeight}px` : ''}</span>
            </div>
            <div className="flex justify-between font-medium text-gray-800">
              <span>New</span>
              <span>
                {estimating ? 'Calculating…' : formatSize(estimatedSize)}
                {target === 'image' && width && height ? ` · ${width}×${height}px` : ''}
              </span>
            </div>
          </div>

          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={downloadMutation.isPending} onClick={() => downloadMutation.mutate()}>
              <Download size={14} /> Download
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
