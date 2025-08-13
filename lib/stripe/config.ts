import Stripe from 'stripe'

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-12-18.acacia',
  typescript: true,
})

export const PRICE_IDS = {
  starter: process.env.STRIPE_PRICE_STARTER_MONTHLY!,
  pro: process.env.STRIPE_PRICE_PRO_MONTHLY!,
  unlimited: process.env.STRIPE_PRICE_UNLIMITED_MONTHLY!,
} as const

export const SUBSCRIPTION_TIERS = {
  free: {
    name: 'Free',
    price: 0,
    tokensPerMonth: 5000,
    projects: 1,
    features: [
      '1 project',
      '5,000 tokens/month',
      'Outline + 1 chapter',
      'Watermarked exports',
      'Basic support'
    ]
  },
  starter: {
    name: 'Starter',
    price: 19,
    tokensPerMonth: 50000,
    projects: 3,
    features: [
      '3 projects',
      '50,000 tokens/month',
      'Unlimited chapters',
      'All export formats',
      'Email support'
    ]
  },
  pro: {
    name: 'Pro',
    price: 49,
    tokensPerMonth: 200000,
    projects: -1, // unlimited
    features: [
      'Unlimited projects',
      '200,000 tokens/month',
      'Priority AI generation',
      'Advanced features',
      'Priority support'
    ]
  },
  unlimited: {
    name: 'Unlimited',
    price: 99,
    tokensPerMonth: -1, // unlimited
    projects: -1, // unlimited
    features: [
      'Everything in Pro',
      'Unlimited tokens',
      'API access',
      'White-label exports',
      'Dedicated support'
    ]
  }
} as const

export type SubscriptionTier = keyof typeof SUBSCRIPTION_TIERS