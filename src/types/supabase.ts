import { MemoCategory } from './memo'

export type MemoRow = {
  id: string
  title: string
  content: string
  category: MemoCategory
  tags: string[]
  created_at: string
  updated_at: string
}

export type MemoInsert = {
  id?: string
  title: string
  content: string
  category: MemoCategory
  tags?: string[]
  created_at?: string
  updated_at?: string
}

export type MemoUpdate = Partial<MemoInsert>

export type MemoSummaryRow = {
  id: string
  memo_id: string
  summary: string
  token_count: number
  created_at: string
}

export type MemoSummaryInsert = {
  memo_id: string
  summary: string
  token_count?: number
  created_at?: string
}

export interface Database {
  public: {
    Tables: {
      memos: {
        Row: MemoRow
        Insert: MemoInsert
        Update: MemoUpdate
      }
      memo_summaries: {
        Row: MemoSummaryRow
        Insert: MemoSummaryInsert
        Update: Partial<MemoSummaryInsert>
      }
    }
  }
}

