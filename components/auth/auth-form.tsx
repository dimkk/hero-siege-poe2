'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Flame } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export function AuthForm({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)

    try {
      const result = isSignUp
        ? await authClient.signUp.email({ email, password, name: name.trim() })
        : await authClient.signIn.email({ email, password })

      if (result.error) {
        setError('We could not verify those details. Please try again.')
        return
      }

      router.push('/')
      router.refresh()
    } catch {
      setError('The realm could not be reached. Please try again shortly.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-art" aria-hidden="true" />
      <Link className="auth-back" href="/">
        <ArrowLeft aria-hidden="true" /> Back to the Reach
      </Link>
      <section className="auth-card" aria-labelledby="auth-heading">
        <div className="auth-mark"><Flame aria-hidden="true" /></div>
        <p className="eyebrow">THE LAST FLAME ENDURES</p>
        <h1 id="auth-heading">{isSignUp ? 'Take your oath.' : 'Return to the Reach.'}</h1>
        <p className="auth-copy">
          {isSignUp
            ? 'Bind your campaign to an account. Your banner, warfront influence, and hard-won relics will follow you.'
            : 'Your campaign is waiting where you left it.'}
        </p>
        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <label className="auth-field">
              <span>Wanderer name</span>
              <input
                autoComplete="nickname"
                maxLength={20}
                minLength={2}
                onChange={(event) => setName(event.target.value)}
                placeholder="How the March will remember you"
                required
                value={name}
              />
            </label>
          )}
          <label className="auth-field">
            <span>Email</span>
            <input
              autoComplete="email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </label>
          <label className="auth-field">
            <span>Password</span>
            <input
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              maxLength={128}
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              required
              type="password"
              value={password}
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" disabled={pending} type="submit">
            {pending ? 'ENTERING THE REACH…' : isSignUp ? 'CREATE YOUR ACCOUNT' : 'SIGN IN'}
          </button>
        </form>
        <p className="auth-switch">
          {isSignUp ? 'Already sworn?' : 'New to the March?'}{' '}
          <Link href={isSignUp ? '/sign-in' : '/sign-up'}>
            {isSignUp ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
        <p className="auth-footnote">You can also explore the playable guest expedition without an account.</p>
      </section>
    </main>
  )
}
