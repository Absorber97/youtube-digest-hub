"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useSoundFeedback } from "@/lib/sounds/useSoundFeedback";

const faqs = [
  {
    value: "item-1",
    question: "What's Prompt Mode vs Auto Mode?",
    answer:
      "Two ways to use Craftie! Prompt Mode: Craftie creates your note with placeholders, then gives you prompts to paste into ChatGPT, Claude, or Gemini. Auto Mode: add your API key and Craftie fills everything automatically. Both work beautifully!",
  },
  {
    value: "item-2",
    question: "What are MCP prompts vs Manual prompts?",
    answer:
      "In Prompt Mode, you'll see two tabs. MCP prompts work with Craft's AI integration - one click and your AI fills the note directly. Manual prompts are copy-paste friendly for any AI chat. MCP is faster if you have it set up!",
  },
  {
    value: "item-3",
    question: "How long does processing take?",
    answer:
      "Shorts: super quick, under 30 seconds. Regular videos: about a minute. Long podcasts: a few minutes. The longer the video, the more thorough the notes - worth the little wait!",
  },
  {
    value: "item-4",
    question: "Does it work with YouTube Shorts?",
    answer:
      "Absolutely! Shorts process in seconds. You'll get a neat TLDR and key points - perfect for catching up on trending content without endless scrolling.",
  },
  {
    value: "item-5",
    question: "Why did my video fail?",
    answer:
      "A few possible reasons! Proxy servers might be busy - try again in a few minutes. AI rate limits can also cause hiccups - try tweaking Advanced Settings or switch to Prompt Mode. And Craftie needs YouTube captions to work, so if they're missing, that might be why.",
  },
  {
    value: "item-6",
    question: "Is Craftie completely free?",
    answer:
      "Yes! There are some limits during busy times (proxy servers have capacity limits), but it's plenty for everyday use. Proxy BYOK support is coming soon for unlimited access!",
  },
  {
    value: "item-7",
    question: "Which AI model should I use?",
    answer:
      "For longer videos (15+ min), GPT-5.2 or Gemini 3 Pro handle big content beautifully. For shorter clips, any model works great. Honestly, can't go wrong!",
  },
  {
    value: "item-8",
    question: "Why use this instead of just asking ChatGPT?",
    answer:
      "Generic AI tends to oversummarize and lose the good stuff. Craftie is purpose-built for YouTube - structured sections, timestamps, action items, beautiful Craft formatting. Everything in one place, ready to use.",
  },
];

export function FAQ() {
  const { playClick } = useSoundFeedback();

  return (
    <section className="w-full py-16 sm:py-24 px-4 sm:px-6 lg:px-12 below-fold">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="text-center mb-12 sm:mb-16">
          <h2 className="text-white text-3xl font-bold mb-4">
            Frequently Asked Questions
          </h2>
          <p className="text-white/60">
            Everything you need to know about Craftie
          </p>
        </div>

        {/* Accordion */}
        <Accordion
          type="single"
          collapsible
          className="space-y-4"
          onValueChange={(value) => {
            if (value) playClick();
          }}
        >
          {faqs.map((faq) => (
            <AccordionItem
              key={faq.value}
              value={faq.value}
              className="border border-white/10 rounded-full data-[state=open]:rounded-2xl bg-white/5 backdrop-blur-sm px-6 sm:px-8 hover:bg-white/[0.08] transition-all"
            >
              <AccordionTrigger className="text-white hover:text-[#ffca7f] hover:no-underline transition-colors text-base sm:text-lg md:text-xl text-left">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-white/70 leading-relaxed text-sm sm:text-base">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

export default FAQ;
