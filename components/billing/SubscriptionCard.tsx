'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Check, Loader2, Zap, CreditCard } from 'lucide-react'
import { SUBSCRIPTION_TIERS, SubscriptionTier } from '@/lib/stripe/config'
import { toast } from 'sonner'

interface SubscriptionCardProps {
  currentTier: SubscriptionTier
  tokensUsed: number
  tokensLimit: number
  hasActiveSubscription: boolean
}

export function SubscriptionCard({
  currentTier,
  tokensUsed,
  tokensLimit,
  hasActiveSubscription
}: SubscriptionCardProps) {
  const [isLoading, setIsLoading] = useState<string | null>(null)
  const router = useRouter()

  const currentTierData = SUBSCRIPTION_TIERS[currentTier]
  const usagePercentage = tokensLimit > 0 ? (tokensUsed / tokensLimit) * 100 : 0

  const handleUpgrade = async (tier: string) => {
    setIsLoading(tier)

    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier })
      })

      const data = await response.json()

      if (data.url) {
        window.location.href = data.url
      } else {
        throw new Error('Failed to create checkout session')
      }
    } catch (error) {
      console.error('Upgrade error:', error)
      toast.error('Failed to start upgrade process')
    } finally {
      setIsLoading(null)
    }
  }

  const handleManageSubscription = async () => {
    setIsLoading('manage')

    try {
      const response = await fetch('/api/stripe/portal', {
        method: 'POST'
      })

      const data = await response.json()

      if (data.url) {
        window.location.href = data.url
      } else {
        throw new Error('Failed to open billing portal')
      }
    } catch (error) {
      console.error('Portal error:', error)
      toast.error('Failed to open billing portal')
    } finally {
      setIsLoading(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Current Plan */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Current Plan</CardTitle>
              <CardDescription>
                {currentTierData.name} Plan
              </CardDescription>
            </div>
            <Badge variant={currentTier === 'free' ? 'secondary' : 'default'} className="text-lg px-3 py-1">
              {currentTierData.name}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span>Token Usage</span>
              <span className="font-medium">
                {tokensUsed.toLocaleString()} / {tokensLimit === -1 ? '∞' : tokensLimit.toLocaleString()}
              </span>
            </div>
            {tokensLimit > 0 && (
              <Progress value={usagePercentage} className="h-2" />
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-medium">Plan Features:</h4>
            <ul className="space-y-1">
              {currentTierData.features.map((feature, i) => (
                <li key={i} className="flex items-center text-sm text-gray-600 dark:text-gray-400">
                  <Check className="h-4 w-4 mr-2 text-green-600" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
        {hasActiveSubscription && (
          <CardFooter>
            <Button
              variant="outline"
              className="w-full"
              onClick={handleManageSubscription}
              disabled={isLoading === 'manage'}
            >
              {isLoading === 'manage' ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading...
                </>
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4" />
                  Manage Subscription
                </>
              )}
            </Button>
          </CardFooter>
        )}
      </Card>

      {/* Upgrade Options */}
      {currentTier !== 'unlimited' && (
        <div>
          <h3 className="text-lg font-semibold mb-4">Upgrade Your Plan</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(SUBSCRIPTION_TIERS).map(([tier, data]) => {
              if (tier === 'free' || tier === currentTier) return null

              const isDowngrade = ['starter', 'pro'].indexOf(tier) < ['starter', 'pro'].indexOf(currentTier)
              if (isDowngrade) return null

              return (
                <Card key={tier} className="relative">
                  {tier === 'pro' && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-blue-600">Most Popular</Badge>
                    </div>
                  )}
                  <CardHeader>
                    <CardTitle>{data.name}</CardTitle>
                    <CardDescription>
                      <span className="text-3xl font-bold">${data.price}</span>
                      <span className="text-gray-600">/month</span>
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {data.features.map((feature, i) => (
                        <li key={i} className="flex items-start text-sm">
                          <Check className="h-4 w-4 mr-2 text-green-600 mt-0.5 flex-shrink-0" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Button
                      className="w-full"
                      onClick={() => handleUpgrade(tier)}
                      disabled={isLoading === tier}
                    >
                      {isLoading === tier ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        <>
                          <Zap className="mr-2 h-4 w-4" />
                          Upgrade to {data.name}
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}