'use client'

import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { Zap } from 'lucide-react'
import Link from 'next/link'

interface UsageBarProps {
  used: number
  limit: number
  tier: string
}

export function UsageBar({ used, limit, tier }: UsageBarProps) {
  const percentage = limit > 0 ? (used / limit) * 100 : 0
  const isNearLimit = percentage > 80
  const isAtLimit = percentage >= 100

  const formatNumber = (num: number) => {
    if (num === -1) return '∞'
    return num.toLocaleString()
  }

  return (
    <div className="flex items-center space-x-4">
      <div className="flex-1">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-gray-600 dark:text-gray-400">
            Tokens Used
          </span>
          <span className={`font-medium ${isAtLimit ? 'text-red-600' : isNearLimit ? 'text-amber-600' : ''}`}>
            {formatNumber(used)} / {formatNumber(limit)}
          </span>
        </div>
        {limit > 0 && (
          <Progress 
            value={Math.min(percentage, 100)} 
            className={`h-1.5 ${isAtLimit ? '[&>div]:bg-red-600' : isNearLimit ? '[&>div]:bg-amber-600' : ''}`}
          />
        )}
      </div>
      {tier === 'free' && (
        <Link href="/projects/settings">
          <Button size="sm" variant="outline" className="h-7 text-xs">
            <Zap className="h-3 w-3 mr-1" />
            Upgrade
          </Button>
        </Link>
      )}
    </div>
  )
}