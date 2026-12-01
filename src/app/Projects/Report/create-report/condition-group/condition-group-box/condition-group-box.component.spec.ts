import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConditionGroupBoxComponent } from './condition-group-box.component';

describe('ConditionGroupBoxComponent', () => {
  let component: ConditionGroupBoxComponent;
  let fixture: ComponentFixture<ConditionGroupBoxComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConditionGroupBoxComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ConditionGroupBoxComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
