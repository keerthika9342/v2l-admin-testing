import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { authApi, adminManagementApi } from '../../api/auth'
import { useAuthStore } from '../../store/authStore'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'

const schema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Required'),
})
type FormData = z.infer<typeof schema>

export const LoginPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setAuth = useAuthStore(s => s.setAuth)

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormData) => {
    try {
      const res = await authApi.login(data.email, data.password)
      const { user } = res.data

      if (!['admin', 'super_admin'].includes(user.role)) {
        await authApi.logout()
        toast.error('Access denied. This portal is for admins only.')
        return
      }

      // Auto-fix: if admin has no referral code, generate one now
      if (!user.referral_code && user.role !== 'super_admin') {
        try {
          const codeRes = await adminManagementApi.ensureReferralCode()
          user.referral_code = codeRes.data.referral_code
          toast.success(`Referral code generated: ${user.referral_code}`)
        } catch {
          // Non-fatal — continue login
        }
      }

      setAuth(user)
      navigate('/dashboard')
    } catch (err: any) {
      toast.error(err.response?.data?.detail || t('auth.invalidCredentials'))
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4">
            V2L
          </div>
          <h1 className="text-2xl font-bold text-gray-800">{t('auth.welcome')}</h1>
          <p className="text-gray-500 text-sm mt-1">Admin Portal</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label={t('auth.email')} type="email" error={errors.email?.message} {...register('email')} />
          <Input label={t('auth.password')} type="password" error={errors.password?.message} {...register('password')} />
          <Button type="submit" loading={isSubmitting} className="w-full">{t('auth.loginBtn')}</Button>
        </form>
      </div>
    </div>
  )
}