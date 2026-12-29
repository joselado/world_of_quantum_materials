// The parts of the three recipes, one behind the portal of each original world. Each
// says one real step of how such a crystal is made or tuned. What is measured is told
// as measured, and what is only predicted as predicted.
export interface RecipePart {
  id: string;
  world: number;
  title: string;
  paragraphs: string[];
}

const part = (world: number, title: string, ...paragraphs: string[]): RecipePart => ({ id: `part${world}`, world, title, paragraphs });

export const RECIPES: RecipePart[] = [
  part(1, 'The twist', 'Lay one MoTe₂ sheet on another one and turn it by a little less than four degrees. The two lattices make a moiré pattern, a few nanometers wide, and in this pattern the bands become flat and topological.'),
  part(2, 'The filling', 'Leave two holes for every three moiré cells. At this filling the twisted bilayer shows the fractional quantum Hall effect without any magnetic field. This has been measured.'),
  part(3, 'The border', 'A gate can set another filling on one half of the same crystal. Near the fractional state there are signs of superconductivity too. Let the two regions share one long edge, and keep it clean.'),
  part(4, 'The stair', 'Stack five graphene layers so that each one is shifted by the same small step, like a stair. This order is called rhombohedral, and it makes the lowest bands very flat.'),
  part(5, 'The neighbor', 'Lay boron nitride on one side, turned by less than one degree against the graphene. The two lattices almost agree, so a wide moiré pattern appears, and it gives the flat band its cells.'),
  part(6, 'The field', 'Push the electrons away from the boron nitride with an electric field and fill the band only in part, and a fractional quantum Hall state appears without a magnetic one. Rhombohedral graphene also superconducts, at other fields and fillings. So with a gate divided in two, both phases could stand side by side.'),
  part(7, 'Two turns', 'Turn the second graphene sheet by a small angle, and the third one again by the same angle, in the same direction. Every pair of neighbors has a moiré pattern of its own.'),
  part(8, 'The beat', 'Two patterns that almost agree beat like two tones. A third pattern appears, hundreds of nanometers long, and it carries the slow changes of the other two. This is the super-moiré.'),
  part(9, 'The domains', 'The atoms relax a little, and the long pattern divides into domains. Inside one domain the two moiré patterns fit together, and the bands are flat and topological.'),
  part(10, 'The lines between', 'Fill the band of one domain to two thirds and let its neighbor superconduct, again and again over the whole sheet. When many of the lines between them work together, theory predicts the Fibonacci anyon. Nobody has measured it in a material yet. You would be the first one to see it.'),
];
