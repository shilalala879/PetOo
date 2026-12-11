import type { PetRecord } from '../../types/petoo';

export function getSuggestedQuestions(selectedPet: PetRecord | null): string[] {
  if (!selectedPet) {
    return [
      'What foods are commonly unsafe across dogs, cats, birds, and rabbits?',
      'How do I tell the difference between normal resting and signs of stress in birds or reptiles?',
      'What water parameters and weekly maintenance help keep freshwater fish healthy?',
      'How should I prepare organized notes before a veterinary appointment?',
    ];
  }

  const name = selectedPet.name;
  switch (selectedPet.category) {
    case 'Dogs':
      return [
        `Review ${name}'s upcoming care tasks and tell me what needs attention soon.`,
        `Based on ${name}'s profile and allergies, what feeding & treat safety tips should I keep in mind?`,
        `Help me prepare questions for ${name}'s next veterinary checkup.`,
        `What daily mental enrichment and grooming habits suit ${name}'s breed and activity level?`,
      ];
    case 'Cats':
      return [
        `Review ${name}'s current care routine and highlight any overdue or upcoming tasks.`,
        `What subtle behavior or litter box changes in cats warrant a veterinarian visit?`,
        `What everyday household plants and human foods are unsafe around ${name}?`,
        `Help me prepare a checklist for ${name}'s next veterinary checkup.`,
      ];
    case 'Birds':
      return [
        `What household fumes, cookware, or foods are toxic to ${selectedPet.species || 'birds'} like ${name}?`,
        `Review ${name}'s care schedule and suggest healthy cage hygiene & foraging routines.`,
        `What early signs of illness or stress in birds mean I should contact an avian vet promptly?`,
        `What safe fresh greens and pellet balance should I ask an avian vet about for ${name}?`,
      ];
    case 'Fish & Aquatic':
      return [
        `Review ${name}'s tank maintenance tasks and explain key water quality habits to stay consistent.`,
        `What feeding practices prevent overfeeding and ammonia spikes for ${selectedPet.species || 'aquatic pets'}?`,
        `What signs in aquatic animals indicate urgent water-quality or health issues?`,
        `Help me organize tank history and observations before consulting an aquatic vet.`,
      ];
    case 'Rabbits':
      return [
        `Why is continuous hay intake and gut motility critical for ${name}, and when is GI slowdown urgent?`,
        `Review ${name}'s care planner routines and suggest rabbit-safe enrichment and grooming tips.`,
        `Which leafy greens and treats are generally safe vs unsafe for rabbits like ${name}?`,
        `Help me prepare questions for ${name}'s exotic veterinarian visit.`,
      ];
    case 'Hamsters':
    case 'Other Small Mammals':
      return [
        `Review ${name}'s care schedule and suggest species-appropriate habitat & bedding hygiene.`,
        `What subtle signs in ${selectedPet.species || 'small mammals'} mean prompt veterinary care is needed?`,
        `What dietary safety guidelines apply to ${selectedPet.species || 'small mammals'} like ${name}?`,
        `Help me organize observations before an exotic vet appointment for ${name}.`,
      ];
    case 'Reptiles':
      return [
        `Review ${name}'s habitat and feeding tasks — what should I watch for in temperature, humidity, and UVB?`,
        `What shedding or appetite changes in ${selectedPet.species || 'reptiles'} warrant a reptile vet check?`,
        `What general nutrition and supplement questions should I confirm with an exotic vet for ${name}?`,
        `Help me prepare a husbandry summary for ${name}'s next vet visit.`,
      ];
    default:
      return [
        `Summarize ${name}'s profile, allergies, and upcoming care planner tasks.`,
        `What species-specific habitat and nutrition essentials apply to ${selectedPet.species}?`,
        `Help me prepare organized questions for ${name}'s next veterinary consultation.`,
        `What red-flag signs mean I should seek urgent veterinary assessment?`,
      ];
  }
}
