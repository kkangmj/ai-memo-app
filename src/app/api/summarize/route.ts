import { GoogleGenAI } from '@google/genai'
import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServiceRoleClient } from '@/lib/supabaseServer'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' })

export async function POST(request: NextRequest) {
  try {
    const { content, memoId } = await request.json()

    if (!content || typeof content !== 'string') {
      return NextResponse.json(
        { error: '메모 내용이 필요합니다.' },
        { status: 400 }
      )
    }

    if (!memoId || typeof memoId !== 'string') {
      return NextResponse.json(
        { error: 'memoId가 필요합니다.' },
        { status: 400 }
      )
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY가 설정되지 않았습니다.' },
        { status: 500 }
      )
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash-001',
      contents: `다음 메모 내용을 간단명료하게 요약해주세요. 핵심 내용과 주요 포인트를 3-5문장으로 정리해주세요:\n\n${content}`,
      config: {
        maxOutputTokens: 500,
        temperature: 0.3,
        topP: 0.9,
        topK: 40,
      },
    })

    const summary = response.text

    if (!summary) {
      return NextResponse.json(
        { error: '요약을 생성할 수 없습니다.' },
        { status: 500 }
      )
    }

    const tokenCount = response.usageMetadata?.totalTokenCount || 0
    const supabase = getSupabaseServiceRoleClient()
    const { data: insertResult, error: insertError } = await supabase
      .from('memo_summaries')
      .insert({
        memo_id: memoId,
        summary,
        token_count: tokenCount,
      })
      .select('id, created_at')
      .single()

    if (insertError) {
      console.error('요약을 Supabase에 저장하지 못했습니다.', insertError)
      return NextResponse.json(
        { error: '요약 저장에 실패했습니다.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      summary,
      tokenCount,
      savedAt: insertResult?.created_at,
    })
  } catch (error) {
    console.error('Summarization error:', error)
    return NextResponse.json(
      {
        error: '요약 생성 중 오류가 발생했습니다.',
        details: error instanceof Error ? error.message : '알 수 없는 오류',
      },
      { status: 500 }
    )
  }
}

