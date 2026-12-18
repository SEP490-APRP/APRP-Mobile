import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { AppText } from './AppText'

type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'danger-outline'

export type ButtonProps = Omit<PressableProps, 'children'> & {
  title: string
  variant?: Variant
  loading?: boolean
  icon?: LucideIcon
  lines?: number
  className?: string
  textClassName?: string
}

const containerByVariant: Record<Variant, string> = {
  primary: 'bg-leaf-700 active:bg-leaf-800',
  outline: 'border border-leaf-700 bg-white active:bg-leaf-50',
  ghost: 'bg-transparent active:bg-leaf-50',
  danger: 'bg-sale active:opacity-90',
  'danger-outline': 'border border-sale bg-white active:bg-rose-50',
}

const textByVariant: Record<Variant, string> = {
  primary: 'text-white',
  outline: 'text-leaf-700',
  ghost: 'text-leaf-700',
  danger: 'text-white',
  'danger-outline': 'text-sale',
}

export function Button({
  title,
  variant = 'primary',
  loading = false,
  disabled,
  icon: Icon,
  lines = 2,
  className,
  textClassName,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading
  const iconColor =
    variant === 'primary' || variant === 'danger'
      ? colors.white
      : variant === 'danger-outline'
        ? colors.sale
        : colors.leaf700
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      className={cn(
        'min-h-[52px] flex-row items-center justify-center rounded-card px-5',
        containerByVariant[variant],
        isDisabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <View className="max-w-full flex-row items-center justify-center gap-1.5">
        {loading ? (
          <ActivityIndicator color={iconColor} />
        ) : (
          Icon && <Icon size={18} color={iconColor} />
        )}
        <AppText weight="bold" numberOfLines={lines} className={cn('shrink text-center text-base leading-snug', textByVariant[variant], textClassName)}>
          {title}
        </AppText>
      </View>
    </Pressable>
  )
}
