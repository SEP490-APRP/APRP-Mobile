import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { walletApi, type BankAccountCreateRequest } from '@/services/wallet.service'

export const walletKeys = {
  all: ['wallet'] as const,
  me: () => [...walletKeys.all, 'me'] as const,
  transactions: (page: number, size: number) => [...walletKeys.all, 'me', 'tx', page, size] as const,
  topups: () => [...walletKeys.all, 'me', 'topups'] as const,
  withdrawals: () => [...walletKeys.all, 'me', 'withdrawals'] as const,
  bankAccounts: () => [...walletKeys.all, 'me', 'bank-accounts'] as const,
}

/** Ví của tôi (Shipper / Shop) */
export function useMyWallet(enabled = true) {
  return useQuery({ queryKey: walletKeys.me(), queryFn: walletApi.getMyWallet, enabled })
}

export function useMyWalletTransactions(page = 0, size = 10) {
  return useQuery({
    queryKey: walletKeys.transactions(page, size),
    queryFn: () => walletApi.getMyTransactions(page, size),
  })
}

/** Lịch sử các lệnh nạp tiền vào ví của tôi */
export function useMyTopups(enabled = true) {
  return useQuery({
    queryKey: walletKeys.topups(),
    queryFn: walletApi.getMyTopups,
    enabled,
  })
}

/** Tạo link PayOS nạp ví */
export function useCreateTopup() {
  return useMutation({ mutationFn: walletApi.createTopup })
}

/** Xác nhận lệnh nạp sau khi quay lại từ PayOS, tải lại ví (kể cả ví Shop) */
export function useConfirmTopup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: walletApi.confirmTopup,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['shop-wallet'] })
    },
  })
}

/** Lịch sử các lệnh rút tiền của tôi */
export function useMyWithdrawals() {
  return useQuery({
    queryKey: walletKeys.withdrawals(),
    queryFn: walletApi.getMyWithdrawals,
  })
}

/** Yêu cầu rút tiền từ ví về ngân hàng */
export function useRequestWithdraw() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: walletApi.requestWithdraw,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  })
}

/** Tài khoản ngân hàng đã lưu của tôi */
export function useMyBankAccounts(enabled = true) {
  return useQuery({
    queryKey: walletKeys.bankAccounts(),
    queryFn: walletApi.getMyBankAccounts,
    enabled,
  })
}

export function useAddBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: BankAccountCreateRequest) => walletApi.addBankAccount(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.bankAccounts() }),
  })
}

export function useSetDefaultBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => walletApi.setDefaultBankAccount(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.bankAccounts() }),
  })
}

export function useDeleteBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => walletApi.deleteBankAccount(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.bankAccounts() }),
  })
}
