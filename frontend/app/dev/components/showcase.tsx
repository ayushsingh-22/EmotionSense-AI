"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SelectField, SelectItem } from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleChip } from "@/components/ui/toggle-chip";
import { toast } from "@/hooks/use-toast";

export function Showcase() {
  const [pressed, setPressed] = useState(false);
  const addToast = () => toast({ title: "Reflection saved", description: "You can return to it whenever you like." });

  return (
    <>
      <PageHeader title="Component showcase" description="MindHaven controls and interaction states." />
      <div className="grid gap-gutter-lg">
        <Card className="grid gap-4 p-gutter-lg">
          <h2 className="text-headline-md">Actions</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button">Primary</Button>
            <Button type="button" variant="secondary">Secondary</Button>
            <Button type="button" variant="text">Text action</Button>
            <Button type="button" variant="danger">Danger</Button>
            <Button type="button" loading>Saving</Button>
            <IconButton label="Add reflection" variant="outline" onClick={addToast}><Plus aria-hidden="true" /></IconButton>
          </div>
        </Card>
        <div className="grid gap-gutter-md md:grid-cols-2">
          <Card variant="tonal" className="grid content-start gap-4 p-gutter-lg">
            <h2 className="text-headline-md">Inputs</h2>
            <Input label="Title" placeholder="A quiet moment" />
            <Textarea label="Reflection" error="Write a few words to save this reflection." />
            <SelectField label="Activity" defaultValue="breathing">
              <SelectItem value="breathing">Breathing</SelectItem>
              <SelectItem value="rest">Rest</SelectItem>
            </SelectField>
            <Switch label="Reduce motion" />
            <div><ToggleChip pressed={pressed} onClick={() => setPressed(value => !value)}>Calm</ToggleChip></div>
          </Card>
          <Card variant="outlined" className="grid content-start gap-4 p-gutter-lg">
            <h2 className="text-headline-md">Navigation and feedback</h2>
            <Tabs defaultValue="written">
              <TabsList aria-label="Reflection views">
                <TabsTrigger value="written">Written</TabsTrigger>
                <TabsTrigger value="summary">Summary</TabsTrigger>
              </TabsList>
              <TabsContent value="written">Your written reflections.</TabsContent>
              <TabsContent value="summary">Your daily summaries.</TabsContent>
            </Tabs>
            <div className="flex flex-wrap gap-2">
              <Dialog>
                <DialogTrigger asChild><Button type="button" variant="outline">Open dialog</Button></DialogTrigger>
                <DialogContent title="Save your reflection?" description="You can come back and edit it any time.">
                  <DialogClose asChild><Button type="button">Finish</Button></DialogClose>
                </DialogContent>
              </Dialog>
              <Sheet>
                <SheetTrigger asChild><Button type="button" variant="outline">Open sheet</Button></SheetTrigger>
                <SheetContent title="Activity details" description="Take a moment before you begin.">
                  <SheetClose asChild><Button type="button" variant="secondary">Done</Button></SheetClose>
                </SheetContent>
              </Sheet>
              <Button type="button" variant="text" onClick={addToast}>Show toast</Button>
            </div>
            <p className="font-sans text-mono-timer tabular-nums" aria-label="Two minutes and thirty seconds">02:30</p>
          </Card>
        </div>
        <EmptyState title="Nothing here yet" description="Whenever you’re ready, a few words are enough." />
      </div>
    </>
  );
}
