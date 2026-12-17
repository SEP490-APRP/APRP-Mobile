import { ChevronDown, ChevronUp, Lightbulb } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { AppText } from '@/components/ui'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { useChatbotRole } from '../chatbotLinks'
import { getMobileRoleUiConfig } from '../config/roleChatbotConfig'
import { useChatbotStore } from '../stores/useChatbotStore'

export function ChatbotSuggestions() {
  const [expanded, setExpanded] = useState(true)
  const sendMessage = useChatbotStore((s) => s.sendMessage)
  const isLoading = useChatbotStore((s) => s.isLoading)
  const serverConfig = useChatbotStore((s) => s.serverConfig)
  const role = useChatbotRole()
  const ui = getMobileRoleUiConfig(role, serverConfig)
  const Chevron = expanded ? ChevronDown : ChevronUp

  return (
    <View className="border-t border-line bg-leaf-50">
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={expanded ? 'Thu gọn gợi ý câu hỏi' : 'Mở gợi ý câu hỏi'}
        className="min-h-11 flex-row items-center justify-between px-3"
      >
        <View className="flex-row items-center gap-1.5">
          <Lightbulb size={15} color={colors.leaf700} />
          <AppText weight="semibold" className="text-caption text-leaf-700">
            Gợi ý cho {ui.roleBadge}
          </AppText>
        </View>
        <Chevron size={16} color={colors.inkMuted} />
      </Pressable>
      {expanded && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-2 px-3 pb-2.5"
        >
          {ui.suggestions.map((suggestion) => (
            <Pressable
              key={suggestion.id}
              disabled={isLoading}
              onPress={() => void sendMessage(suggestion.prompt)}
              accessibilityRole="button"
              className={cn(
                'min-h-9 justify-center rounded-full border border-leaf-200 bg-white px-3 active:bg-leaf-100',
                isLoading && 'opacity-50',
              )}
            >
              <AppText weight="medium" className="text-caption text-leaf-800">
                {suggestion.label}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  )
}
