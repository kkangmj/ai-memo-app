'use client'

import { useEffect, useCallback, useState, useMemo } from 'react'
import { Memo, MEMO_CATEGORIES } from '@/types/memo'
import MarkdownPreview from '@uiw/react-markdown-preview'
import { getSupabaseBrowserClient } from '@/lib/supabaseClient'

interface MemoViewerProps {
  isOpen: boolean
  memo: Memo | null
  onClose: () => void
  onEdit: (memo: Memo) => void
  onDelete: (id: string) => void
}

export default function MemoViewer({
  isOpen,
  memo,
  onClose,
  onEdit,
  onDelete,
}: MemoViewerProps) {
  const [summary, setSummary] = useState<string>('')
  const [isLoadingSummary, setIsLoadingSummary] = useState(false)
  const [summaryError, setSummaryError] = useState<string>('')
  const [isFetchingSavedSummary, setIsFetchingSavedSummary] = useState(false)
  const [summaryUpdatedAt, setSummaryUpdatedAt] = useState<string | null>(null)
  const supabase = useMemo(() => getSupabaseBrowserClient(), [])
  const memoId = memo?.id

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    },
    [onClose]
  )

  useEffect(() => {
    if (!isOpen) return

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [handleKeyDown, isOpen])

  useEffect(() => {
    // 메모가 변경되면 요약 초기화
    setSummary('')
    setSummaryError('')
    setSummaryUpdatedAt(null)
  }, [memoId])

  useEffect(() => {
    if (!memoId) return

    let isMounted = true
    setIsFetchingSavedSummary(true)

    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('memo_summaries')
          .select('summary, created_at')
          .eq('memo_id', memoId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (!isMounted) return

        if (error) {
          console.error('저장된 요약을 불러오지 못했습니다.', error)
          return
        }

        type SummaryData = { summary: string; created_at: string } | null
        const summaryData = data as SummaryData
        if (summaryData?.summary) {
          setSummary(summaryData.summary)
          setSummaryUpdatedAt(summaryData.created_at)
        }
      } catch (error) {
        if (!isMounted) return
        console.error('저장된 요약 조회 중 오류가 발생했습니다.', error)
      } finally {
        if (isMounted) {
          setIsFetchingSavedSummary(false)
        }
      }
    })()

    return () => {
      isMounted = false
    }
  }, [memoId, supabase])

  const handleGenerateSummary = async () => {
    if (!memo) return

    setIsLoadingSummary(true)
    setSummaryError('')

    try {
      const response = await fetch('/api/summarize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: memo.content, memoId: memo.id }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || '요약 생성에 실패했습니다.')
      }

      setSummary(data.summary)
      setSummaryUpdatedAt(data.savedAt ?? new Date().toISOString())
    } catch (error) {
      setSummaryError(
        error instanceof Error ? error.message : '요약 생성 중 오류가 발생했습니다.'
      )
    } finally {
      setIsLoadingSummary(false)
    }
  }

  if (!isOpen || !memo) {
    return null
  }

  const handleDelete = () => {
    if (window.confirm('정말로 이 메모를 삭제하시겠습니까?')) {
      onDelete(memo.id)
    }
  }

  const handleOverlayClick = () => {
    onClose()
  }

  const handleContentClick = (event: React.MouseEvent) => {
    event.stopPropagation()
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-black bg-opacity-60 flex items-center justify-center p-4"
      onClick={handleOverlayClick}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto"
        onClick={handleContentClick}
      >
        <div className="border-b border-gray-100 px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-400 mb-1">카테고리</p>
            <span className="px-3 py-1 text-sm rounded-full bg-gray-100 text-gray-700">
              {MEMO_CATEGORIES[memo.category as keyof typeof MEMO_CATEGORIES] ||
                memo.category}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleGenerateSummary}
              disabled={isLoadingSummary}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-purple-200 text-purple-600 hover:bg-purple-50 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoadingSummary ? (
                <>
                  <svg
                    className="w-4 h-4 animate-spin"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  요약 중...
                </>
              ) : (
                <>
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  요약 생성
                </>
              )}
            </button>
            <button
              onClick={() => onEdit(memo)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 transition-colors text-sm"
            >
              편집
            </button>
            <button
              onClick={handleDelete}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors text-sm"
            >
              삭제
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label="닫기"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>

        <div className="px-6 py-6 space-y-4">
          <div>
            <p className="text-xs text-gray-400 mb-1">제목</p>
            <h2 className="text-2xl font-semibold text-gray-900 break-words">
              {memo.title}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-gray-500">
            <div>
              <span className="block text-gray-400 text-xs mb-1">작성일</span>
              {new Date(memo.createdAt).toLocaleString('ko-KR')}
            </div>
            <div>
              <span className="block text-gray-400 text-xs mb-1">수정일</span>
              {new Date(memo.updatedAt).toLocaleString('ko-KR')}
            </div>
          </div>

          {memo.tags.length > 0 && (
            <div>
              <p className="text-xs text-gray-400 mb-2">태그</p>
              <div className="flex flex-wrap gap-2">
                {memo.tags.map(tag => (
                  <span
                    key={tag}
                    className="px-3 py-1 bg-blue-50 text-blue-700 text-sm rounded-full"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div data-color-mode="light">
            <p className="text-xs text-gray-400 mb-2">내용</p>
            <div className="border border-gray-200 rounded-xl p-6 bg-white overflow-x-auto markdown-preview">
              <MarkdownPreview
                source={memo.content}
                wrapperElement={{
                  'data-color-mode': 'light',
                }}
              />
            </div>
          </div>

          {(summary || summaryError || isFetchingSavedSummary) && (
            <div className="mt-6">
              <p className="text-xs text-gray-400 mb-2">AI 요약</p>
              <div className="border border-purple-200 rounded-xl p-6 bg-purple-50">
                {isFetchingSavedSummary ? (
                  <div className="flex items-center gap-2 text-purple-600">
                    <svg
                      className="w-4 h-4 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    <span className="text-sm">저장된 요약을 불러오는 중...</span>
                  </div>
                ) : summaryError ? (
                  <div className="flex items-start gap-2 text-red-600">
                    <svg
                      className="w-5 h-5 flex-shrink-0 mt-0.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <div>
                      <p className="font-medium">오류가 발생했습니다</p>
                      <p className="text-sm mt-1">{summaryError}</p>
                    </div>
                  </div>
                ) : summary ? (
                  <div data-color-mode="light">
                    {summaryUpdatedAt && (
                      <p className="text-xs text-purple-600 mb-3">
                        {new Date(summaryUpdatedAt).toLocaleString('ko-KR')} 저장됨
                      </p>
                    )}
                    <MarkdownPreview
                      source={summary}
                      wrapperElement={{
                        'data-color-mode': 'light',
                      }}
                      className="bg-transparent"
                    />
                  </div>
                ) : (
                  <p className="text-sm text-purple-700">
                    아직 저장된 요약이 없습니다. 요약 생성을 눌러보세요.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

