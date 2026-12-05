import React, { useEffect, useState } from 'react'
import { esevaiApi } from '../../api/esevai'

type FileKind = 'document' | 'payment' | 'signature' | 'final_document'

interface Props {
  kind: FileKind
  id: number
  alt: string
  className?: string
}

export const SecureFilePreview: React.FC<Props> = ({ kind, id, alt, className = '' }) => {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    setUrl(null)
    setFailed(false)

    esevaiApi.downloadFile(kind, id, { downloadFormat: 'original' })
      .then(response => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(new Blob([response.data]))
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, kind])

  if (failed) {
    return <span className="text-xs text-gray-400">Preview unavailable</span>
  }
  if (!url) {
    return <span className="text-xs text-gray-400">Loading preview…</span>
  }
  return <img src={url} alt={alt} className={className} />
}
