'use client'

import { useState, useEffect, useCallback, useMemo as useReactMemo } from 'react'
import { v4 as uuidv4, validate as validateUuid } from 'uuid'
import { Memo, MemoFormData } from '@/types/memo'
import { localStorageUtils } from '@/utils/localStorage'
import { getSupabaseBrowserClient } from '@/lib/supabaseClient'
import type { MemoRow } from '@/types/supabase'

const mapRowToMemo = (row: MemoRow): Memo => ({
  id: row.id,
  title: row.title,
  content: row.content,
  category: row.category,
  tags: row.tags ?? [],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

export const useMemos = () => {
  const supabase = useReactMemo(() => getSupabaseBrowserClient(), [])
  const [memos, setMemos] = useState<Memo[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')

  const migrateLegacyMemos = useCallback(async () => {
    if (typeof window === 'undefined') return

    const legacyMemos = localStorageUtils.getMemos()
    if (legacyMemos.length === 0) return

    try {
      const validLegacyIds = legacyMemos
        .map(memo => memo.id)
        .filter(id => validateUuid(id))

      let existingIds = new Set<string>()

      if (validLegacyIds.length > 0) {
        const { data: existingRows, error: existingError } = await supabase
          .from('memos')
          .select('id')
          .in('id', validLegacyIds)

        if (existingError) {
          throw existingError
        }

        type MemoRow = { id: string }
        const rows = (existingRows as MemoRow[]) || []
        existingIds = new Set(rows.map(row => row.id))
      }

      const memosToInsert = legacyMemos
        .map(memo => {
          const normalizedId = validateUuid(memo.id) ? memo.id : uuidv4()
          return {
            normalizedId,
            memo,
          }
        })
        .filter(({ normalizedId }) => !existingIds.has(normalizedId))
        .map(({ normalizedId, memo }) => ({
          id: normalizedId,
          title: memo.title,
          content: memo.content,
          category: memo.category,
          tags: memo.tags,
          created_at: memo.createdAt,
          updated_at: memo.updatedAt,
        }))

      if (memosToInsert.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: insertError } = await (supabase.from('memos') as any).upsert(memosToInsert)
        if (insertError) {
          throw insertError
        }
      }

      localStorageUtils.clearMemos()
    } catch (error) {
      console.error('로컬 메모를 Supabase로 이전하는 데 실패했습니다.', error)
    }
  }, [supabase])

  const loadMemos = useCallback(async () => {
    const { data, error } = await supabase
      .from('memos')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      throw error
    }

    return (data ?? []).map(mapRowToMemo)
  }, [supabase])

  useEffect(() => {
    let isMounted = true

    const initialize = async () => {
      setLoading(true)

      try {
        await migrateLegacyMemos()
        const fetchedMemos = await loadMemos()
        if (isMounted) {
          setMemos(fetchedMemos)
        }
      } catch (error) {
        console.error('Supabase에서 메모를 불러오지 못했습니다.', error)
        if (isMounted) {
          setMemos([])
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    initialize()

    return () => {
      isMounted = false
    }
  }, [loadMemos, migrateLegacyMemos])

  const refreshMemos = useCallback(async () => {
    try {
      const fetchedMemos = await loadMemos()
      setMemos(fetchedMemos)
    } catch (error) {
      console.error('메모 목록을 새로고침하는 데 실패했습니다.', error)
    }
  }, [loadMemos])

  // 메모 생성
  const createMemo = useCallback(
    (formData: MemoFormData): void => {
      const timestamp = new Date().toISOString()
      const pendingMemo: Memo = {
        id: uuidv4(),
        ...formData,
        createdAt: timestamp,
        updatedAt: timestamp,
      }

      setMemos(prev => [pendingMemo, ...prev])

      ;(async () => {
        try {
          /* eslint-disable @typescript-eslint/no-explicit-any */
          const { data, error } = await (supabase
            .from('memos') as any)
            .insert({
              id: pendingMemo.id,
              title: pendingMemo.title,
              content: pendingMemo.content,
              category: pendingMemo.category,
              tags: pendingMemo.tags,
              created_at: pendingMemo.createdAt,
              updated_at: pendingMemo.updatedAt,
            })
            .select('*')
            .single()
          /* eslint-enable @typescript-eslint/no-explicit-any */

          if (error) {
            console.error('메모 생성 실패:', error)
            setMemos(prev => prev.filter(memo => memo.id !== pendingMemo.id))
            alert('메모 생성에 실패했습니다. 다시 시도해주세요.')
            return
          }

          if (data) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const savedMemo = mapRowToMemo(data as any)
            setMemos(prev => prev.map(memo => (memo.id === savedMemo.id ? savedMemo : memo)))
          }
        } catch (error) {
          console.error('메모 생성 중 예상치 못한 오류가 발생했습니다.', error)
          setMemos(prev => prev.filter(memo => memo.id !== pendingMemo.id))
        }
      })()
    },
    [supabase]
  )

  // 메모 업데이트
  const updateMemo = useCallback(
    (id: string, formData: MemoFormData): void => {
      const existingMemo = memos.find(memo => memo.id === id)
      if (!existingMemo) return

      const updatedMemo: Memo = {
        ...existingMemo,
        ...formData,
        updatedAt: new Date().toISOString(),
      }

      setMemos(prev => prev.map(memo => (memo.id === id ? updatedMemo : memo)))

      ;(async () => {
        try {
          const updateData = {
            title: updatedMemo.title,
            content: updatedMemo.content,
            category: updatedMemo.category,
            tags: updatedMemo.tags,
            updated_at: updatedMemo.updatedAt,
          }
          /* eslint-disable @typescript-eslint/no-explicit-any */
          const { data, error } = await (supabase
            .from('memos') as any)
            .update(updateData)
            .eq('id', id)
            .select('*')
            .single()
          /* eslint-enable @typescript-eslint/no-explicit-any */

          if (error) {
            console.error('메모 업데이트 실패:', error)
            setMemos(prev => prev.map(memo => (memo.id === id ? existingMemo : memo)))
            alert('메모 수정에 실패했습니다. 다시 시도해주세요.')
            return
          }

          if (data) {
            setMemos(prev =>
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              prev.map(memo => (memo.id === id ? mapRowToMemo(data as any) : memo))
            )
          }
        } catch (error) {
          console.error('메모 업데이트 중 예상치 못한 오류가 발생했습니다.', error)
          setMemos(prev => prev.map(memo => (memo.id === id ? existingMemo : memo)))
        }
      })()
    },
    [memos, supabase]
  )

  // 메모 삭제
  const deleteMemo = useCallback(
    (id: string): void => {
      const existingMemo = memos.find(memo => memo.id === id)
      if (!existingMemo) return

      setMemos(prev => prev.filter(memo => memo.id !== id))

      ;(async () => {
        try {
          const { error } = await supabase.from('memos').delete().eq('id', id)

          if (error) {
            console.error('메모 삭제 실패:', error)
            setMemos(prev =>
              [...prev, existingMemo].sort(
                (a, b) =>
                  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
              )
            )
            alert('메모 삭제에 실패했습니다. 다시 시도해주세요.')
          }
        } catch (error) {
          console.error('메모 삭제 중 예상치 못한 오류가 발생했습니다.', error)
          setMemos(prev =>
            [...prev, existingMemo].sort(
              (a, b) =>
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            )
          )
        }
      })()
    },
    [memos, supabase]
  )

  // 메모 검색
  const searchMemos = useCallback((query: string): void => {
    setSearchQuery(query)
  }, [])

  // 카테고리 필터링
  const filterByCategory = useCallback((category: string): void => {
    setSelectedCategory(category)
  }, [])

  // 특정 메모 가져오기
  const getMemoById = useCallback(
    (id: string): Memo | undefined => {
      return memos.find(memo => memo.id === id)
    },
    [memos]
  )

  // 필터링된 메모 목록
  const filteredMemos = useReactMemo(() => {
    let filtered = memos

    // 카테고리 필터링
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(memo => memo.category === selectedCategory)
    }

    // 검색 필터링
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(
        memo =>
          memo.title.toLowerCase().includes(query) ||
          memo.content.toLowerCase().includes(query) ||
          memo.tags.some(tag => tag.toLowerCase().includes(query))
      )
    }

    return filtered
  }, [memos, selectedCategory, searchQuery])

  // 모든 메모 삭제
  const clearAllMemos = useCallback((): void => {
    const previousMemos = memos
    setMemos([])
    setSearchQuery('')
    setSelectedCategory('all')

    ;(async () => {
      try {
        const { error } = await supabase.from('memos').delete().not('id', 'is', null)

        if (error) {
          console.error('모든 메모 삭제 실패:', error)
          setMemos(previousMemos)
        }
      } catch (error) {
        console.error('모든 메모 삭제 중 오류가 발생했습니다.', error)
        setMemos(previousMemos)
      }
    })()
  }, [memos, supabase])

  // 통계 정보
  const stats = useReactMemo(() => {
    const totalMemos = memos.length
    const categoryCounts = memos.reduce(
      (acc, memo) => {
        acc[memo.category] = (acc[memo.category] || 0) + 1
        return acc
      },
      {} as Record<string, number>
    )

    return {
      total: totalMemos,
      byCategory: categoryCounts,
      filtered: filteredMemos.length,
    }
  }, [memos, filteredMemos])

  return {
    // 상태
    memos: filteredMemos,
    allMemos: memos,
    loading,
    searchQuery,
    selectedCategory,
    stats,

    // 메모 CRUD
    createMemo,
    updateMemo,
    deleteMemo,
    getMemoById,

    // 필터링 & 검색
    searchMemos,
    filterByCategory,

    // 유틸리티
    clearAllMemos,
    refreshMemos,
  }
}
