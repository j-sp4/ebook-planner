'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { 
  BookOpen, Users, FileText, Hash, Clock, 
  Plus, X, Edit2, Check, ChevronDown, ChevronRight 
} from 'lucide-react'
import { LedgerData } from '@/types/database'

interface LedgerSidebarProps {
  ledger: LedgerData
  currentChapter: number
  onUpdate?: (updates: Partial<LedgerData>) => void
  readOnly?: boolean
}

export function LedgerSidebar({ 
  ledger, 
  currentChapter, 
  onUpdate,
  readOnly = false 
}: LedgerSidebarProps) {
  const [editingFact, setEditingFact] = useState<number | null>(null)
  const [newFact, setNewFact] = useState('')
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    brief: true,
    style: true,
    facts: true,
    glossary: false,
    recaps: false
  })

  // Ensure ledger has all required properties
  const safeLedger: LedgerData = {
    book_brief: ledger?.book_brief || '',
    voice_style: ledger?.voice_style || [],
    must_haves: ledger?.must_haves || [],
    must_nots: ledger?.must_nots || [],
    outline: ledger?.outline || [],
    entities: ledger?.entities || { characters: [], concepts: [] },
    facts: ledger?.facts || [],
    glossary: ledger?.glossary || {},
    recaps: ledger?.recaps || {}
  }

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }))
  }

  const addFact = () => {
    if (newFact.trim() && onUpdate) {
      onUpdate({ facts: [...safeLedger.facts, newFact.trim()] })
      setNewFact('')
    }
  }

  const updateFact = (index: number, value: string) => {
    if (onUpdate) {
      const newFacts = [...safeLedger.facts]
      newFacts[index] = value
      onUpdate({ facts: newFacts })
      setEditingFact(null)
    }
  }

  const removeFact = (index: number) => {
    if (onUpdate) {
      onUpdate({ facts: safeLedger.facts.filter((_, i) => i !== index) })
    }
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center">
          <BookOpen className="mr-2 h-5 w-5" />
          Continuity Ledger
        </CardTitle>
        <CardDescription className="text-xs">
          Maintain consistency across chapters
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden p-0">
        <ScrollArea className="h-full px-4 pb-4">
          <div className="space-y-4">
            {/* Book Brief */}
            <div>
              <button
                onClick={() => toggleSection('brief')}
                className="flex items-center justify-between w-full text-left py-2"
              >
                <h4 className="text-sm font-medium flex items-center">
                  <FileText className="mr-2 h-4 w-4" />
                  Book Brief
                </h4>
                {expandedSections.brief ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {expandedSections.brief && (
                <p className="text-sm text-gray-600 dark:text-gray-400 pl-6">
                  {safeLedger.book_brief}
                </p>
              )}
            </div>

            {/* Voice & Style */}
            <div>
              <button
                onClick={() => toggleSection('style')}
                className="flex items-center justify-between w-full text-left py-2"
              >
                <h4 className="text-sm font-medium flex items-center">
                  <Users className="mr-2 h-4 w-4" />
                  Voice & Style
                </h4>
                {expandedSections.style ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {expandedSections.style && (
                <div className="pl-6 space-y-2">
                  {safeLedger.voice_style.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {safeLedger.voice_style.map((style, i) => (
                        <Badge key={i} variant="secondary" className="text-xs">
                          {style}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500">No style preferences set</p>
                  )}
                  
                  {safeLedger.must_haves.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-green-700 dark:text-green-400 mb-1">Must Include:</p>
                      <ul className="list-disc list-inside text-xs text-gray-600 dark:text-gray-400 space-y-0.5">
                        {safeLedger.must_haves.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  
                  {safeLedger.must_nots.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-red-700 dark:text-red-400 mb-1">Must Avoid:</p>
                      <ul className="list-disc list-inside text-xs text-gray-600 dark:text-gray-400 space-y-0.5">
                        {safeLedger.must_nots.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Facts */}
            <div>
              <button
                onClick={() => toggleSection('facts')}
                className="flex items-center justify-between w-full text-left py-2"
              >
                <h4 className="text-sm font-medium flex items-center">
                  <Hash className="mr-2 h-4 w-4" />
                  Established Facts ({safeLedger.facts.length})
                </h4>
                {expandedSections.facts ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {expandedSections.facts && (
                <div className="pl-6 space-y-2">
                  {safeLedger.facts.map((fact, i) => (
                    <div key={i} className="flex items-start gap-2 group">
                      {editingFact === i ? (
                        <>
                          <Input
                            value={fact}
                            onChange={(e) => {
                              const newFacts = [...safeLedger.facts]
                              newFacts[i] = e.target.value
                              onUpdate?.({ facts: newFacts })
                            }}
                            className="text-xs h-7"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') updateFact(i, fact)
                              if (e.key === 'Escape') setEditingFact(null)
                            }}
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            onClick={() => updateFact(i, fact)}
                          >
                            <Check className="h-3 w-3" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <p className="text-xs text-gray-600 dark:text-gray-400 flex-1">
                            • {fact}
                          </p>
                          {!readOnly && (
                            <div className="opacity-0 group-hover:opacity-100 flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                onClick={() => setEditingFact(i)}
                              >
                                <Edit2 className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                onClick={() => removeFact(i)}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                  {!readOnly && (
                    <div className="flex gap-2">
                      <Input
                        value={newFact}
                        onChange={(e) => setNewFact(e.target.value)}
                        placeholder="Add new fact..."
                        className="text-xs h-7"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addFact()
                        }}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2"
                        onClick={addFact}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Glossary */}
            <div>
              <button
                onClick={() => toggleSection('glossary')}
                className="flex items-center justify-between w-full text-left py-2"
              >
                <h4 className="text-sm font-medium flex items-center">
                  <Hash className="mr-2 h-4 w-4" />
                  Glossary ({Object.keys(safeLedger.glossary).length})
                </h4>
                {expandedSections.glossary ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {expandedSections.glossary && (
                <div className="pl-6 space-y-1">
                  {Object.entries(safeLedger.glossary).length > 0 ? (
                    Object.entries(safeLedger.glossary).map(([term, definition]) => (
                      <div key={term} className="text-xs">
                        <span className="font-medium">{term}:</span>{' '}
                        <span className="text-gray-600 dark:text-gray-400">{definition}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-gray-500">No terms defined yet</p>
                  )}
                </div>
              )}
            </div>

            {/* Chapter Recaps */}
            <div>
              <button
                onClick={() => toggleSection('recaps')}
                className="flex items-center justify-between w-full text-left py-2"
              >
                <h4 className="text-sm font-medium flex items-center">
                  <Clock className="mr-2 h-4 w-4" />
                  Previous Chapters
                </h4>
                {expandedSections.recaps ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {expandedSections.recaps && (
                <div className="pl-6 space-y-2">
                  {Object.entries(safeLedger.recaps).length > 0 ? (
                    Object.entries(safeLedger.recaps)
                      .sort(([a], [b]) => parseInt(a) - parseInt(b))
                      .filter(([ch]) => parseInt(ch) < currentChapter)
                      .map(([chapter, recap]) => (
                        <div key={chapter} className="space-y-1">
                          <p className="text-xs font-medium">Chapter {chapter}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-400">{recap}</p>
                        </div>
                      ))
                  ) : (
                    <p className="text-xs text-gray-500">No chapters written yet</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}