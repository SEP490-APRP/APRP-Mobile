import { Building2, Check, ChevronLeft, Landmark, Search } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native'
import { AppText, BottomSheet, Button, ConfirmDialog, TextField } from '@/components/ui'
import { money } from '@/features/product'
import { MIN_WITHDRAW_AMOUNT, VIETNAM_BANKS } from '@/services/wallet.service'
import type { BankAccountResponse } from '@/services/wallet.types'
import { colors } from '@/theme/colors'
import { cn } from '@/utils/helpers'
import { useAddBankAccount, useMyBankAccounts, useRequestWithdraw } from '../hooks/useWalletQueries'
import { parseAmount } from '../utils/topup'

type WithdrawStep = 'form' | 'bank' | 'confirm'

function toAsciiUpper(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
}

export function WithdrawSheet({
  visible,
  onClose,
  availableBalance = 0,
  onSuccess,
}: {
  visible: boolean
  onClose: () => void
  availableBalance?: number
  onSuccess?: () => void
}) {
  const withdrawMutation = useRequestWithdraw()
  const addBankMutation = useAddBankAccount()
  const savedBanksQuery = useMyBankAccounts(visible)
  const savedBanks = savedBanksQuery.data ?? []

  const [step, setStep] = useState<WithdrawStep>('form')
  const [textAmount, setTextAmount] = useState('')
  const [selectedBank, setSelectedBank] = useState(VIETNAM_BANKS[0].name)
  const [bankQuery, setBankQuery] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountHolder, setAccountHolder] = useState('')
  const [note, setNote] = useState('')
  const [saveBank, setSaveBank] = useState(false)
  const [touched, setTouched] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successDialog, setSuccessDialog] = useState<string | null>(null)
  const [appliedSavedDefault, setAppliedSavedDefault] = useState(false)

  useEffect(() => {
    if (!visible) return
    setStep('form')
    setTouched(false)
    setSubmitError(null)
    setBankQuery('')
    setTextAmount('')
    setAccountNumber('')
    setAccountHolder('')
    setNote('')
    setSaveBank(false)
    setAppliedSavedDefault(false)
  }, [visible])

  // Tự điền tài khoản ngân hàng mặc định đã lưu khi mở sheet lần đầu
  useEffect(() => {
    if (!visible || appliedSavedDefault || savedBanks.length === 0) return
    const def = savedBanks.find((b) => b.isDefault) ?? savedBanks[0]
    if (def) {
      setSelectedBank(def.bankName)
      setAccountNumber(def.bankAccountNumber)
      setAccountHolder(toAsciiUpper(def.bankAccountHolder))
      setAppliedSavedDefault(true)
    }
  }, [visible, savedBanks, appliedSavedDefault])

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase()
    if (!q) return VIETNAM_BANKS
    return VIETNAM_BANKS.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
    )
  }, [bankQuery])

  const amount = parseAmount(textAmount)
  const maxIntegerBalance = Math.floor(Math.max(0, availableBalance))

  let amountError: string | undefined
  if (touched) {
    if (!amount) {
      amountError = 'Vui lòng nhập số tiền muốn rút'
    } else if (amount < MIN_WITHDRAW_AMOUNT) {
      amountError = `Số tiền rút tối thiểu là ${money(MIN_WITHDRAW_AMOUNT)}`
    } else if (amount > maxIntegerBalance) {
      amountError = `Số dư khả dụng không đủ (tối đa ${money(maxIntegerBalance)})`
    }
  }

  const accountError =
    touched && accountNumber.trim().length < 6 ? 'Số tài khoản không hợp lệ' : undefined
  const holderError =
    touched && accountHolder.trim().length < 3 ? 'Vui lòng nhập họ tên chủ tài khoản' : undefined

  const isValid =
    amount >= MIN_WITHDRAW_AMOUNT &&
    amount <= maxIntegerBalance &&
    accountNumber.trim().length >= 6 &&
    accountHolder.trim().length >= 3 &&
    Boolean(selectedBank)

  const alreadySaved = useMemo(
    () =>
      savedBanks.some(
        (b) =>
          b.bankName === selectedBank &&
          b.bankAccountNumber.trim() === accountNumber.trim(),
      ),
    [savedBanks, selectedBank, accountNumber],
  )

  const applySavedBank = (b: BankAccountResponse) => {
    setSelectedBank(b.bankName)
    setAccountNumber(b.bankAccountNumber)
    setAccountHolder(toAsciiUpper(b.bankAccountHolder))
    setSaveBank(false)
    setSubmitError(null)
  }

  const handleMaxPress = () => {
    if (maxIntegerBalance >= MIN_WITHDRAW_AMOUNT) {
      setTextAmount(String(maxIntegerBalance))
    }
  }

  const handleGoConfirm = () => {
    setTouched(true)
    setSubmitError(null)
    if (!isValid) return
    setStep('confirm')
  }

  const handleConfirmSubmit = async () => {
    setSubmitError(null)
    const normalizedHolder = toAsciiUpper(accountHolder.trim())
    try {
      await withdrawMutation.mutateAsync({
        amount,
        bankName: selectedBank,
        bankAccountNumber: accountNumber.trim(),
        bankAccountName: normalizedHolder,
        bankAccountHolder: normalizedHolder,
        note: note.trim() || undefined,
      })

      if (saveBank && !alreadySaved) {
        await addBankMutation
          .mutateAsync({
            bankName: selectedBank,
            bankAccountNumber: accountNumber.trim(),
            bankAccountHolder: normalizedHolder,
            setAsDefault: savedBanks.length === 0,
          })
          .catch(() => undefined)
      }

      setSuccessDialog(
        `Yêu cầu rút ${money(amount)} về ngân hàng ${selectedBank} đã được tạo thành công. Ban quản trị sẽ đối soát và giải ngân trong 24h làm việc.`,
      )
      onSuccess?.()
    } catch (err: any) {
      const msg =
        err?.data?.message ||
        err?.response?.data?.message ||
        err?.message ||
        'Có lỗi xảy ra khi tạo yêu cầu rút tiền'
      setSubmitError(msg)
      setStep('form')
    }
  }

  const sheetTitle =
    step === 'bank'
      ? 'Chọn ngân hàng thụ hưởng'
      : step === 'confirm'
        ? 'Xác nhận lệnh rút tiền'
        : 'Rút tiền về ngân hàng'

  const sheetSubtitle =
    step === 'bank'
      ? 'Tìm theo tên hoặc mã viết tắt ngân hàng'
      : `Số dư khả dụng: ${money(maxIntegerBalance)}`

  return (
    <>
      <BottomSheet
        visible={visible && successDialog == null}
        onClose={() => !withdrawMutation.isPending && onClose()}
        title={sheetTitle}
        subtitle={sheetSubtitle}
        error={submitError}
        footer={
          step === 'bank' ? (
            <Button
              title="Quay lại"
              icon={ChevronLeft}
              variant="outline"
              onPress={() => setStep('form')}
              className="min-h-[48px] w-full"
              textClassName="text-sm"
            />
          ) : step === 'confirm' ? (
            <>
              <Button
                title="Chỉnh sửa"
                variant="outline"
                disabled={withdrawMutation.isPending}
                onPress={() => setStep('form')}
                className="min-h-[48px] flex-1 px-3"
                textClassName="text-sm"
              />
              <Button
                title={`Xác nhận rút ${money(amount)}`}
                loading={withdrawMutation.isPending}
                onPress={() => void handleConfirmSubmit()}
                className="min-h-[48px] flex-[1.6] px-3"
                textClassName="text-sm"
              />
            </>
          ) : (
            <>
              <Button
                title="Huỷ"
                variant="outline"
                disabled={withdrawMutation.isPending}
                onPress={onClose}
                className="min-h-[48px] flex-1 px-3"
                textClassName="text-sm"
              />
              <Button
                title={amount ? `Tiếp tục · ${money(amount)}` : 'Tiếp tục'}
                loading={withdrawMutation.isPending}
                onPress={handleGoConfirm}
                className="min-h-[48px] flex-[1.6] px-3"
                textClassName="text-sm"
              />
            </>
          )
        }
      >
        {step === 'bank' ? (
          <View className="gap-3 pb-2">
            <View className="flex-row items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2">
              <Search size={16} color={colors.inkSubtle} />
              <TextInput
                value={bankQuery}
                onChangeText={setBankQuery}
                placeholder="Tìm Vietcombank, MB, ACB, TCB..."
                placeholderTextColor={colors.inkSubtle}
                className="flex-1 py-1 text-sm text-ink"
              />
            </View>
            <View className="gap-1">
              {filteredBanks.map((b) => {
                const selected = selectedBank === b.name
                return (
                  <Pressable
                    key={b.code}
                    onPress={() => {
                      setSelectedBank(b.name)
                      setStep('form')
                    }}
                    className={cn(
                      'flex-row items-center justify-between rounded-xl border px-3 py-3',
                      selected ? 'border-leaf-600 bg-leaf-50' : 'border-line/70 bg-white',
                    )}
                  >
                    <View className="flex-row items-center gap-3">
                      <View className="h-8 w-14 items-center justify-center rounded bg-slate-100">
                        <AppText weight="bold" className="text-xs text-ink-muted">
                          {b.code}
                        </AppText>
                      </View>
                      <AppText weight={selected ? 'bold' : 'medium'} className="text-sm text-ink">
                        {b.name}
                      </AppText>
                    </View>
                    {selected && <Check size={16} color={colors.leaf700} />}
                  </Pressable>
                )
              })}
              {filteredBanks.length === 0 && (
                <AppText className="py-6 text-center text-xs text-ink-muted">
                  Không tìm thấy ngân hàng phù hợp.
                </AppText>
              )}
            </View>
          </View>
        ) : step === 'confirm' ? (
          <View className="gap-3 pb-2">
            <View className="rounded-xl border border-leaf-200 bg-leaf-50/70 p-4 gap-2">
              <View className="flex-row items-center justify-between">
                <AppText className="text-xs text-ink-muted">Số tiền rút</AppText>
                <AppText weight="extrabold" className="text-lg text-leaf-800">
                  {money(amount)}
                </AppText>
              </View>
              <View className="h-[1px] bg-leaf-200/70" />
              <View className="flex-row items-center justify-between gap-2">
                <AppText className="text-xs text-ink-muted">Ngân hàng</AppText>
                <AppText weight="bold" className="text-xs text-ink">
                  {selectedBank}
                </AppText>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <AppText className="text-xs text-ink-muted">Số tài khoản</AppText>
                <AppText weight="bold" className="text-xs text-ink">
                  {accountNumber.trim()}
                </AppText>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <AppText className="text-xs text-ink-muted">Chủ tài khoản</AppText>
                <AppText weight="bold" className="text-xs text-ink">
                  {toAsciiUpper(accountHolder.trim())}
                </AppText>
              </View>
              {Boolean(note.trim()) && (
                <View className="flex-row items-center justify-between gap-2">
                  <AppText className="text-xs text-ink-muted">Ghi chú</AppText>
                  <AppText className="max-w-[65%] text-right text-xs text-ink">
                    {note.trim()}
                  </AppText>
                </View>
              )}
            </View>
            <View className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <AppText className="text-xs leading-relaxed text-amber-900">
                Kiểm tra kỹ số tài khoản và họ tên không dấu trước khi xác nhận. Số tiền sẽ được giữ khỏi số dư khả dụng cho tới khi kế toán giải ngân.
              </AppText>
            </View>
          </View>
        ) : (
          <View className="gap-3 pb-2">
            {savedBanks.length > 0 && (
              <View className="gap-1.5">
                <AppText weight="semibold" className="text-xs text-ink-muted">
                  Tài khoản đã lưu ({savedBanks.length})
                </AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                  {savedBanks.map((b) => {
                    const active =
                      b.bankName === selectedBank &&
                      b.bankAccountNumber.trim() === accountNumber.trim()
                    return (
                      <Pressable
                        key={b.id}
                        onPress={() => applySavedBank(b)}
                        className={cn(
                          'flex-row items-center gap-2 rounded-xl border px-3 py-2',
                          active ? 'border-leaf-600 bg-leaf-50' : 'border-line bg-paper',
                        )}
                      >
                        <Landmark size={14} color={active ? colors.leaf700 : colors.inkMuted} />
                        <View>
                          <AppText weight="bold" className={cn('text-xs', active ? 'text-leaf-800' : 'text-ink')}>
                            {b.bankName} · ••••{b.bankAccountNumber.slice(-4)}
                          </AppText>
                          <AppText className="text-xs text-ink-muted">{b.bankAccountHolder}</AppText>
                        </View>
                      </Pressable>
                    )
                  })}
                </ScrollView>
              </View>
            )}

            <View className="gap-1.5">
              <TextField
                label="Số tiền cần rút (đ)"
                keyboardType="number-pad"
                value={amount ? new Intl.NumberFormat('vi-VN').format(amount) : ''}
                onChangeText={setTextAmount}
                placeholder={`Tối thiểu ${money(MIN_WITHDRAW_AMOUNT)}`}
                error={amountError}
              />
              {maxIntegerBalance >= MIN_WITHDRAW_AMOUNT && (
                <Pressable onPress={handleMaxPress} className="self-end py-0.5">
                  <AppText weight="bold" className="text-xs text-leaf-700">
                    Dùng toàn bộ số dư ({money(maxIntegerBalance)})
                  </AppText>
                </Pressable>
              )}
            </View>

            <View className="gap-1">
              <AppText weight="semibold" className="text-sm text-ink">
                Ngân hàng thụ hưởng
              </AppText>
              <Pressable
                onPress={() => setStep('bank')}
                className="min-h-[48px] flex-row items-center justify-between rounded-xl border border-line bg-white px-3"
              >
                <View className="flex-row items-center gap-2">
                  <Building2 size={16} color={colors.leaf700} />
                  <AppText weight="medium" className="text-sm text-ink">
                    {selectedBank}
                  </AppText>
                </View>
                <AppText weight="bold" className="text-xs text-leaf-700">
                  Thay đổi
                </AppText>
              </Pressable>
            </View>

            <TextField
              label="Số tài khoản ngân hàng"
              keyboardType="number-pad"
              value={accountNumber}
              onChangeText={(txt) => setAccountNumber(txt.replace(/\s+/g, ''))}
              placeholder="VD: 1029384756"
              error={accountError}
            />

            <TextField
              label="Tên chủ tài khoản (in hoa không dấu)"
              value={accountHolder}
              onChangeText={(txt) => setAccountHolder(toAsciiUpper(txt))}
              placeholder="VD: NGUYEN VAN A"
              autoCapitalize="characters"
              error={holderError}
            />

            <TextField
              label="Ghi chú (tuỳ chọn)"
              value={note}
              onChangeText={setNote}
              placeholder="VD: Rút cước giao hàng tuần này"
            />

            {!alreadySaved && accountNumber.trim().length >= 6 && accountHolder.trim().length >= 3 && (
              <View className="flex-row items-center justify-between rounded-xl border border-line bg-paper px-3 py-2">
                <AppText className="flex-1 pr-2 text-xs text-ink">
                  Lưu tài khoản ngân hàng này cho lần rút sau
                </AppText>
                <Switch
                  value={saveBank}
                  onValueChange={setSaveBank}
                  trackColor={{ false: '#cbd5e1', true: colors.leaf700 }}
                />
              </View>
            )}
          </View>
        )}
      </BottomSheet>

      <ConfirmDialog
        visible={successDialog != null}
        title="Đã gửi yêu cầu rút tiền"
        message={successDialog ?? undefined}
        confirmLabel="Đã hiểu"
        hideCancel
        onConfirm={() => {
          setSuccessDialog(null)
          onClose()
        }}
        onCancel={() => {
          setSuccessDialog(null)
          onClose()
        }}
      />
    </>
  )
}
