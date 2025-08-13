import { stripe } from '@/lib/stripe/config'
import { createServiceClient } from '@/lib/supabase/server'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'

const relevantEvents = new Set([
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.payment_succeeded',
  'invoice.payment_failed',
])

export async function POST(request: Request) {
  const body = await request.text()
  const headersList = await headers()
  const sig = headersList.get('stripe-signature')

  if (!sig) {
    return NextResponse.json({ error: 'No signature' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err) {
    console.error('Webhook signature verification failed:', err)
    return NextResponse.json(
      { error: 'Webhook signature verification failed' },
      { status: 400 }
    )
  }

  if (!relevantEvents.has(event.type)) {
    return NextResponse.json({ received: true })
  }

  const supabase = await createServiceClient()

  // Check if we've already processed this event
  const { data: existingEvent } = await supabase
    .from('stripe_events')
    .select('id')
    .eq('id', event.id)
    .single()

  if (existingEvent) {
    console.log('Event already processed:', event.id)
    return NextResponse.json({ received: true })
  }

  // Mark event as processed
  await supabase
    .from('stripe_events')
    .insert({ id: event.id, processed: true })

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        
        if (session.mode === 'subscription') {
          const customerId = session.customer as string
          const subscriptionId = session.subscription as string
          const userId = session.metadata?.userId

          if (!userId) {
            throw new Error('No userId in session metadata')
          }

          // Update user profile with Stripe customer ID
          await supabase
            .from('profiles')
            .update({ 
              stripe_customer_id: customerId,
              subscription_tier: 'starter' // Will be updated by subscription.created event
            })
            .eq('id', userId)
        }
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription
        const customerId = subscription.customer as string
        
        // Get user by customer ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_customer_id', customerId)
          .single()

        if (!profile) {
          console.error('No user found for customer:', customerId)
          break
        }

        // Determine tier based on price ID
        const priceId = subscription.items.data[0]?.price.id
        let tier: string = 'free'
        let tokenLimit = 5000

        switch (priceId) {
          case process.env.STRIPE_PRICE_STARTER_MONTHLY:
            tier = 'starter'
            tokenLimit = 50000
            break
          case process.env.STRIPE_PRICE_PRO_MONTHLY:
            tier = 'pro'
            tokenLimit = 200000
            break
          case process.env.STRIPE_PRICE_UNLIMITED_MONTHLY:
            tier = 'unlimited'
            tokenLimit = -1 // unlimited
            break
        }

        // Update user subscription
        await supabase
          .from('profiles')
          .update({
            subscription_tier: tier,
            monthly_tokens_limit: tokenLimit
          })
          .eq('id', profile.id)

        break
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        const customerId = subscription.customer as string
        
        // Get user by customer ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_customer_id', customerId)
          .single()

        if (!profile) {
          console.error('No user found for customer:', customerId)
          break
        }

        // Revert to free tier
        await supabase
          .from('profiles')
          .update({
            subscription_tier: 'free',
            monthly_tokens_limit: 5000
          })
          .eq('id', profile.id)

        break
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice
        const customerId = invoice.customer as string
        
        // Get user by customer ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_customer_id', customerId)
          .single()

        if (!profile) {
          console.error('No user found for customer:', customerId)
          break
        }

        // Reset monthly token usage on successful payment
        const billingReason = invoice.billing_reason
        if (billingReason === 'subscription_cycle' || billingReason === 'subscription_create') {
          await supabase
            .from('profiles')
            .update({ monthly_tokens_used: 0 })
            .eq('id', profile.id)
        }

        break
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const customerId = invoice.customer as string
        
        // Get user by customer ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('id, email')
          .eq('stripe_customer_id', customerId)
          .single()

        if (!profile) {
          console.error('No user found for customer:', customerId)
          break
        }

        // Log payment failure
        console.error('Payment failed for user:', profile.email)
        // In production, send email notification
        
        break
      }

      default:
        console.log(`Unhandled event type: ${event.type}`)
    }
  } catch (error) {
    console.error('Webhook error:', error)
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    )
  }

  return NextResponse.json({ received: true })
}