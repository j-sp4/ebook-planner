'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sparkles, Loader2, RefreshCw, Wand2 } from 'lucide-react'

interface GenerationPanelProps {
  chapterTitle: string
  chapterGoal?: string
  onGenerate: (params: GenerationParams) => void
  isGenerating: boolean
  canRegenerate: boolean
}

export interface GenerationParams {
  goal: string
  includePoints: string[]
  avoidPoints: string[]
  detailLevel: 'brief' | 'normal' | 'deep'
}

export function GenerationPanel({
  chapterTitle,
  chapterGoal = '',
  onGenerate,
  isGenerating,
  canRegenerate
}: GenerationPanelProps) {
  const [goal, setGoal] = useState(chapterGoal)
  const [includePoints, setIncludePoints] = useState('')
  const [avoidPoints, setAvoidPoints] = useState('')
  const [detailLevel, setDetailLevel] = useState<'brief' | 'normal' | 'deep'>('normal')

  const handleGenerate = () => {
    onGenerate({
      goal,
      includePoints: includePoints.split('\n').filter(p => p.trim()),
      avoidPoints: avoidPoints.split('\n').filter(p => p.trim()),
      detailLevel
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center">
          <Sparkles className="mr-2 h-5 w-5" />
          Generation Options
        </CardTitle>
        <CardDescription>
          Configure how AI generates this chapter
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="goal">Chapter Goal</Label>
          <Textarea
            id="goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder={`What should readers learn from "${chapterTitle}"?`}
            className="min-h-[80px] text-sm"
            disabled={isGenerating}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="include">Include These Points</Label>
          <Textarea
            id="include"
            value={includePoints}
            onChange={(e) => setIncludePoints(e.target.value)}
            placeholder="Enter specific points to include (one per line):
• Real-world examples
• Step-by-step instructions
• Common pitfalls"
            className="min-h-[100px] text-sm"
            disabled={isGenerating}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="avoid">Avoid These Topics</Label>
          <Textarea
            id="avoid"
            value={avoidPoints}
            onChange={(e) => setAvoidPoints(e.target.value)}
            placeholder="Enter topics to avoid (one per line):
• Advanced concepts
• Specific technologies"
            className="min-h-[80px] text-sm"
            disabled={isGenerating}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="detail">Detail Level</Label>
          <Select value={detailLevel} onValueChange={(value: any) => setDetailLevel(value)} disabled={isGenerating}>
            <SelectTrigger id="detail">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="brief">
                <div>
                  <div className="font-medium">Brief</div>
                  <div className="text-xs text-gray-600">Quick overview, ~1000 words</div>
                </div>
              </SelectItem>
              <SelectItem value="normal">
                <div>
                  <div className="font-medium">Normal</div>
                  <div className="text-xs text-gray-600">Standard depth, ~2000 words</div>
                </div>
              </SelectItem>
              <SelectItem value="deep">
                <div>
                  <div className="font-medium">Deep</div>
                  <div className="text-xs text-gray-600">Comprehensive, ~3000+ words</div>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="pt-2">
          {canRegenerate ? (
            <Button 
              onClick={handleGenerate} 
              disabled={isGenerating}
              className="w-full"
              variant="outline"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Regenerating...
                </>
              ) : (
                <>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Regenerate Chapter
                </>
              )}
            </Button>
          ) : (
            <Button 
              onClick={handleGenerate} 
              disabled={isGenerating}
              className="w-full"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Wand2 className="mr-2 h-4 w-4" />
                  Generate Chapter
                </>
              )}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}