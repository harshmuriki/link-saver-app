import { DashboardNav } from '@/components/dashboard-nav'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background">
      <DashboardNav />
      <main className="container mx-auto px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pb-10 max-w-5xl">
        {children}
      </main>
    </div>
  )
}
