export type SessionUser = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image?: string | null
  role?: string | null
  phoneNumber?: string | null
  phoneVerified?: boolean | null
  phoneNumberVerified?: boolean | null
  isActive?: boolean | null
  mustChangePassword?: boolean | null
  approvalStatus?: string
  approvalRequestedAt?: Date | null
  approvalProcessedAt?: Date | null
  approvalProcessedBy?: string | null
  rejectionReason?: string | null
  createdAt?: Date
  updatedAt?: Date
  lastLoginAt?: Date | null
}
