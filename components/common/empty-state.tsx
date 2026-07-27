import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import Link from "next/link"

export function EmptyStateCard({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {action ? <CardContent>{action}</CardContent> : null}
    </Card>
  )
}

export function SettingsLinkButton({
  children = "Go to Settings",
}: {
  children?: React.ReactNode
}) {
  return (
    <Button nativeButton={false} render={<Link href="/settings" />}>
      {children}
    </Button>
  )
}

export function PageLoading() {
  return <p className="text-sm text-muted-foreground">Loading…</p>
}
